/**
 * Mesin sinkronisasi produk dari sistem luar (Jubelio, atau sumber lain di masa depan).
 * Tidak tahu apa-apa soal format API Jubelio — konektor cukup mengubah datanya ke `ExternalProduct`.
 *
 * Aturan:
 * - Produk dicocokkan lewat ID eksternal, lalu lewat SKU (induk / varian). Jadi produk yang dibuat manual
 *   di Seller Centre otomatis tersambung bila SKU-nya sama dengan di Jubelio.
 * - Data yang DIKELOLA sumber luar (selalu ditimpa): nama, SKU, barcode, harga, stok, varian, status aktif.
 * - Data LOKAL yang dipertahankan: kategori (produk lama), foto bila sudah ada, deskripsi bila sudah diisi,
 *   label, ulasan, rating, jumlah terjual, flash sale, link Tokopedia.
 * - Produk dari sumber itu yang tidak ada lagi di data (dihapus/nonaktif di Jubelio) → disembunyikan, tidak dihapus.
 */
import type { Product, ProductVariant } from '../../src/types/shop.ts';
import { normalizeProduct } from '../../src/lib/product.ts';
import { guessCategory } from '../../src/lib/category.ts';
import { soldLabelFor } from '../../src/lib/utils.ts';
import type { Store } from '../store/store.ts';

export interface ExternalVariant {
  externalId?: string;
  name: string;
  sku?: string;
  barcode?: string;
  price?: number;
  stock?: number;
}

export interface ExternalProduct {
  /** ID produk induk di sistem luar (wajib, unik) */
  externalId: string;
  name: string;
  sku?: string;
  barcode?: string;
  brand?: string;
  categoryName?: string;
  description?: string;
  /** Harga dasar; bila varian punya harga sendiri, harga produk = termurah */
  price: number;
  /** Stok total (diabaikan bila semua varian punya stok sendiri) */
  stock: number;
  weightGram?: number;
  /** URL foto; foto pertama dipakai sebagai foto utama */
  images?: string[];
  isActive: boolean;
  variants: ExternalVariant[];
}

export interface SyncResult {
  total: number;
  created: number;
  updated: number;
  hidden: number;
  skipped: { externalId: string; reason: string }[];
  /** Contoh hasil pemetaan (untuk mode uji / dry run) */
  preview?: Pick<Product, 'id' | 'name' | 'sku' | 'price' | 'stock' | 'category' | 'variants' | 'isHidden'>[];
}

type Source = 'jubelio';

const upper = (s?: string) => (s ?? '').trim().toUpperCase();

const skusOf = (p: Pick<Product, 'sku' | 'variantOptions'>) =>
  [p.sku, ...(p.variantOptions ?? []).map((v) => v.sku)].map(upper).filter(Boolean);

export interface UpsertOptions {
  /** true = data berisi SEMUA produk dari sumber; yang tidak ada akan disembunyikan */
  complete: boolean;
  /** true = hanya uji coba, tidak disimpan */
  dryRun?: boolean;
  /**
   * Simpan foto dari sumber luar ke penyimpanan sendiri (Supabase Storage / disk) dan kembalikan URL-nya.
   * Hanya dipanggil bila produk belum punya foto. Kosong / gagal → pakai URL asli.
   */
  importImage?: (url: string, productId: string) => Promise<string | undefined>;
}

export async function upsertExternalProducts(
  store: Store,
  source: Source,
  items: ExternalProduct[],
  opts: UpsertOptions
): Promise<SyncResult> {
  const result: SyncResult = { total: items.length, created: 0, updated: 0, hidden: 0, skipped: [], preview: [] };
  const now = new Date().toISOString();

  // Foto diunduh di luar transaksi (bisa lama), lalu dipakai saat menyimpan
  const imported = new Map<string, string>();
  if (opts.importImage && !opts.dryRun) {
    const current = await store.listProducts();
    const hasPhoto = (ext: ExternalProduct) => {
      const extSkus = [ext.sku, ...ext.variants.map((v) => v.sku)].map(upper).filter(Boolean);
      const m = current.find((p) => p.externalIds?.[source] === ext.externalId) ?? current.find((p) => skusOf(p).some((s) => extSkus.includes(s)));
      return Boolean(m?.imageUrl);
    };
    for (const ext of items) {
      const src = ext.images?.[0];
      if (!src || imported.has(src) || hasPhoto(ext)) continue;
      try {
        const saved = await opts.importImage(src, ext.externalId);
        if (saved) imported.set(src, saved);
      } catch (e) {
        console.error('[sync] gagal menyimpan foto', ext.externalId, e instanceof Error ? e.message : e);
      }
    }
  }
  const photoOf = (ext: ExternalProduct) => (ext.images?.[0] ? (imported.get(ext.images[0]) ?? ext.images[0]) : undefined);

  const run = async (db: Store) => {
    const existing = await db.listProducts();
    const byExternal = new Map(existing.filter((p) => p.externalIds?.[source]).map((p) => [p.externalIds![source]!, p]));
    const bySku = new Map<string, Product>();
    for (const p of existing) for (const s of skusOf(p)) bySku.set(s, p);
    const seen = new Set<string>();

    for (const ext of items) {
      if (!ext.externalId || !ext.name?.trim()) {
        result.skipped.push({ externalId: ext.externalId ?? '?', reason: 'ID atau nama kosong' });
        continue;
      }
      if (seen.has(ext.externalId)) {
        result.skipped.push({ externalId: ext.externalId, reason: 'ID ganda di data' });
        continue;
      }
      seen.add(ext.externalId);

      const extSkus = [ext.sku, ...ext.variants.map((v) => v.sku)].map(upper).filter(Boolean);
      const match = byExternal.get(ext.externalId) ?? extSkus.map((s) => bySku.get(s)).find(Boolean);

      const variantOptions: ProductVariant[] = ext.variants
        .filter((v) => v.name?.trim())
        .map((v) => ({
          name: v.name.trim(),
          sku: v.sku?.trim() || undefined,
          barcode: v.barcode?.trim() || undefined,
          price: typeof v.price === 'number' ? Math.round(v.price) : undefined,
          stock: typeof v.stock === 'number' ? Math.max(0, Math.round(v.stock)) : undefined,
          externalId: v.externalId,
        }));
      // Satu varian tanpa nama khusus = produk tanpa varian
      const noRealVariant =
        variantOptions.length === 1 && (variantOptions[0].name === ext.name.trim() || /^(default|standar|-)$/i.test(variantOptions[0].name));
      const sku = ext.sku?.trim() || (noRealVariant ? variantOptions[0]?.sku : undefined);

      const managed: Partial<Product> = {
        name: ext.name.trim(),
        sku,
        barcode: ext.barcode?.trim() || (noRealVariant ? variantOptions[0]?.barcode : undefined),
        brand: ext.brand?.trim() || match?.brand,
        price: Math.max(0, Math.round(noRealVariant ? (variantOptions[0]?.price ?? ext.price) : ext.price)),
        stock: Math.max(0, Math.round(noRealVariant ? (variantOptions[0]?.stock ?? ext.stock) : ext.stock)),
        variants: noRealVariant || variantOptions.length === 0 ? ['Standar'] : variantOptions.map((v) => v.name),
        variantOptions: noRealVariant || variantOptions.length === 0 ? undefined : variantOptions,
        weightGram: ext.weightGram && ext.weightGram > 0 ? Math.round(ext.weightGram) : match?.weightGram,
        source,
        externalIds: { ...(match?.externalIds ?? {}), [source]: ext.externalId },
        syncedAt: now,
      };

      let next: Product;
      if (match) {
        next = {
          ...match,
          ...managed,
          // Foto & deskripsi lokal tidak ditimpa
          imageUrl: match.imageUrl || photoOf(ext),
          description: match.description?.trim() ? match.description : (ext.description ?? '').trim(),
          isHidden: ext.isActive ? match.isHidden : true,
        } as Product;
        result.updated++;
      } else {
        const sold = 0;
        next = {
          id: `jb-${ext.externalId}`,
          category: guessCategory(ext.name, ext.categoryName),
          rating: 5,
          soldCount: sold,
          soldLabel: soldLabelFor(sold),
          location: 'Kab. Tulungagung',
          material: '-',
          description: (ext.description ?? '').trim(),
          specs: [],
          imageUrl: photoOf(ext),
          visual: { shape: 'kapsul', frameColor: '#1E293B', barColor: '#94A3B8', tebokColor: '#B91C1C', accentColor: '#F59E0B', motif: 'polos' },
          reviews: [],
          isHidden: !ext.isActive,
          ...managed,
        } as Product;
        result.created++;
      }
      next = normalizeProduct(next);
      await db.putProduct(next);
      if (result.preview!.length < 20)
        result.preview!.push({
          id: next.id,
          name: next.name,
          sku: next.sku,
          price: next.price,
          stock: next.stock,
          category: next.category,
          variants: next.variants,
          isHidden: next.isHidden,
        });
      // Perbarui indeks agar data berikutnya tidak bentrok
      byExternal.set(ext.externalId, next);
      for (const s of skusOf(next)) bySku.set(s, next);
    }

    // Produk dari sumber ini yang hilang dari data lengkap → sembunyikan
    if (opts.complete) {
      for (const p of await db.listProducts()) {
        const id = p.externalIds?.[source];
        if (p.source === source && id && !seen.has(id) && !p.isHidden) {
          await db.putProduct({ ...p, isHidden: true, syncedAt: now });
          result.hidden++;
        }
      }
    }
  };

  // dryRun: dijalankan dalam transaksi lalu dibatalkan — hasil bisa dilihat tanpa mengubah data
  await store.tx(run, { rollback: Boolean(opts.dryRun) });
  return result;
}
