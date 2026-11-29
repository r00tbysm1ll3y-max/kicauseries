import type { Product, ProductVariant } from '../types/shop';

/** Daftar varian lengkap. Produk lama (hanya nama varian) diubah jadi objek tanpa SKU/harga/stok sendiri. */
export const getVariantOptions = (p: Pick<Product, 'variants' | 'variantOptions'>): ProductVariant[] =>
  p.variantOptions && p.variantOptions.length > 0 ? p.variantOptions : p.variants.map((name) => ({ name }));

export const findVariant = (p: Pick<Product, 'variants' | 'variantOptions'>, name: string): ProductVariant | undefined =>
  getVariantOptions(p).find((v) => v.name === name);

/** Harga untuk varian tertentu (kosong → harga produk) */
export const variantPrice = (p: Product, variantName?: string): number => {
  const v = variantName ? findVariant(p, variantName) : undefined;
  return v?.price ?? p.price;
};

/** Stok untuk varian tertentu (kosong → stok produk) */
export const variantStock = (p: Product, variantName?: string): number => {
  const v = variantName ? findVariant(p, variantName) : undefined;
  return v?.stock ?? p.stock;
};

/** SKU varian, atau SKU induk bila varian tidak punya SKU sendiri */
export const variantSku = (p: Product, variantName?: string): string | undefined => {
  const v = variantName ? findVariant(p, variantName) : undefined;
  return v?.sku || p.sku || undefined;
};

/** Rentang harga bila tiap varian berbeda harga */
export const priceRange = (p: Product): { min: number; max: number } => {
  const prices = getVariantOptions(p).map((v) => v.price ?? p.price);
  return { min: Math.min(p.price, ...prices), max: Math.max(p.price, ...prices) };
};

/* ───────────── Foto & video ───────────── */

/** Maksimal foto tambahan per produk (di luar foto utama) */
export const MAX_EXTRA_IMAGES = 8;

/** Hanya URL http(s) atau path di web sendiri yang boleh dipakai sebagai foto/video */
const safeMediaUrl = (u: unknown): string | undefined => {
  if (typeof u !== 'string') return undefined;
  const s = u.trim();
  return /^(https?:\/\/|\/)[^\s"'<>]+$/i.test(s) && !s.startsWith('//') ? s : undefined;
};

/** Rapikan foto utama, foto tambahan (unik, maks. 8) dan video */
export const normalizeMedia = (p: Product): Product => {
  const imageUrl = safeMediaUrl(p.imageUrl);
  const images = [...new Set((Array.isArray(p.images) ? p.images : []).map(safeMediaUrl).filter((u): u is string => Boolean(u)))]
    .filter((u) => u !== imageUrl)
    .slice(0, MAX_EXTRA_IMAGES);
  const videoUrl = safeMediaUrl(p.videoUrl);
  const { images: _i, videoUrl: _v, imageUrl: _m, ...rest } = p;
  void _i;
  void _v;
  void _m;
  return {
    ...rest,
    ...(imageUrl ? { imageUrl } : {}),
    ...(images.length ? { images } : {}),
    ...(videoUrl ? { videoUrl } : {}),
  };
};

/** Semua URL foto & video milik produk */
export const productMedia = (p: Pick<Product, 'imageUrl' | 'images' | 'videoUrl'> | null | undefined): string[] =>
  p ? [p.imageUrl, ...(p.images ?? []), p.videoUrl].filter((u): u is string => Boolean(u)) : [];

/** Semua foto produk (utama dulu) */
export const productImages = (p: Pick<Product, 'imageUrl' | 'images'>): string[] =>
  [p.imageUrl, ...(p.images ?? [])].filter((u): u is string => Boolean(u));

/* ───────────── Link produk ───────────── */

/** "Sangkar Murai DM 58!" → "sangkar-murai-dm-58" */
export const slugify = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'produk';

/** Link halaman produk, mis. /produk/tp-104347442109/kerodong-murai-double-layer */
export const productPath = (p: Pick<Product, 'id' | 'name'>): string => `/produk/${encodeURIComponent(p.id)}/${slugify(p.name)}`;

/** Ambil ID produk dari path /produk/<id>/<slug> (null bila bukan halaman produk) */
export const productIdFromPath = (pathname: string): string | null => {
  const m = /^\/produk\/([^/]+)(?:\/[^/]*)?\/?$/.exec(pathname);
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return null;
  }
};

/**
 * Rapikan produk sebelum disimpan:
 * - `variants` selalu sama dengan nama-nama di `variantOptions`
 * - bila semua varian punya stok sendiri, stok produk = jumlahnya
 * - harga produk = harga varian termurah (agar katalog & filter tetap benar)
 */
export const normalizeProduct = (input: Product): Product => {
  const p = normalizeMedia(input);
  const opts = (p.variantOptions ?? []).filter((v) => v.name.trim());
  if (opts.length === 0) {
    const { variantOptions: _drop, ...rest } = p;
    void _drop;
    return { ...rest, variants: Array.isArray(p.variants) && p.variants.length ? p.variants : ['Standar'] };
  }
  const allStock = opts.every((v) => typeof v.stock === 'number');
  const priced = opts.filter((v) => typeof v.price === 'number').map((v) => v.price as number);
  return {
    ...p,
    variantOptions: opts,
    variants: opts.map((v) => v.name),
    stock: allStock ? opts.reduce((s, v) => s + (v.stock ?? 0), 0) : p.stock,
    price: priced.length === opts.length ? Math.min(...priced) : p.price,
  };
};
