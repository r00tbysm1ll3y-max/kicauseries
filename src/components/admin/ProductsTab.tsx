import React, { useMemo, useState } from 'react';
import { Copy, Download, Eye, EyeOff, Minus, Pencil, Plus, Search, Trash2, Zap } from 'lucide-react';
import type { Product } from '../../types/shop';
import { CATEGORIES, formatRupiah } from '../../data/catalog';
import { genId } from '../../lib/utils';
import { downloadCsv } from '../../lib/download';
import type { Store } from '../../store/useStore';
import { useConfirm } from '../ui/confirm-context';
import { ProductImage } from '../ProductImage';
import { AdminProductModal } from './AdminProductModal';

/** Alasan harga/stok tidak bisa diedit langsung di tabel (null = bisa diedit) */
const lockReason = (p: Product, field: 'price' | 'stock'): string | null => {
  if (p.source === 'jubelio') return 'Dari Jubelio';
  const opts = p.variantOptions ?? [];
  if (field === 'stock' && opts.length > 0 && opts.every((v) => typeof v.stock === 'number')) return 'Total varian · edit produk';
  if (field === 'price' && opts.some((v) => typeof v.price === 'number')) return 'Harga per varian';
  return null;
};

type StockFilter ='all' | 'low' | 'out' | 'flash' | 'hidden';

const CommitNumber: React.FC<{
  value: number;
  min?: number;
  onCommit: (n: number) => void;
  className: string;
  ariaLabel: string;
}> = ({ value, min = 0, onCommit, className, ariaLabel }) => {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const n = Math.max(min, Math.round(Number(draft) || 0));
    if (n !== value) onCommit(n);
    setDraft(null);
  };
  return (
    <input
      type="number"
      inputMode="numeric"
      aria-label={ariaLabel}
      min={min}
      value={draft ?? value}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') setDraft(null);
      }}
      className={className}
    />
  );
};

export const ProductsTab: React.FC<{ store: Store }> = ({ store }) => {
  const { products, settings } = store;
  const confirm = useConfirm();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Semua');
  const [stockFilter, setStockFilter] = useState<StockFilter>('all');
  const [selected, setSelected] = useState<string[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const low = settings.lowStockThreshold;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (q && !`${p.name} ${p.category} ${p.id} ${p.sku ?? ''} ${(p.variantOptions ?? []).map((v) => v.sku ?? '').join(' ')}`.toLowerCase().includes(q)) return false;
      if (category !== 'Semua' && p.category !== category) return false;
      if (stockFilter === 'low') return p.stock > 0 && p.stock <= low;
      if (stockFilter === 'out') return p.stock === 0;
      if (stockFilter === 'flash') return Boolean(p.isFlashSale);
      if (stockFilter === 'hidden') return Boolean(p.isHidden);
      return true;
    });
  }, [products, search, category, stockFilter, low]);

  const allChecked = filtered.length > 0 && filtered.every((p) => selected.includes(p.id));
  const totalStockValue = products.reduce((s, p) => s + p.price * p.stock, 0);

  const handleDelete = async (p: Product) => {
    if (
      await confirm({
        title: 'Hapus produk?',
        message: `"${p.name}" akan dihapus permanen beserta ulasannya. Pilih "Arsipkan" jika hanya ingin menyembunyikan dari toko.`,
        confirmLabel: 'Hapus',
        danger: true,
      })
    ) {
      store.deleteProduct(p.id);
      setSelected((s) => s.filter((x) => x !== p.id));
    }
  };

  const bulk = async (action: 'hide' | 'show' | 'flash-on' | 'flash-off' | 'delete') => {
    if (action === 'delete') {
      const ok = await confirm({
        title: `Hapus ${selected.length} produk?`,
        message: 'Tindakan ini tidak bisa dibatalkan.',
        confirmLabel: 'Hapus semua',
        danger: true,
      });
      if (!ok) return;
      selected.forEach((id) => store.deleteProduct(id));
      setSelected([]);
      return;
    }
    selected.forEach((id) =>
      store.patchProduct(id, {
        ...(action === 'hide' ? { isHidden: true } : {}),
        ...(action === 'show' ? { isHidden: false } : {}),
        ...(action === 'flash-on' ? { isFlashSale: true } : {}),
        ...(action === 'flash-off' ? { isFlashSale: false } : {}),
      })
    );
    store.showToast(`${selected.length} produk diperbarui.`);
  };

  const exportCsv = () =>
    downloadCsv('katalog-produk.csv', [
      ['ID', 'SKU', 'Nama Produk', 'Kategori', 'Harga', 'Harga Coret', 'Stok', 'Terjual', 'Rating', 'Flash Sale', 'Status'],
      ...products.map((p) => [
        p.id,
        p.sku ?? '',
        p.name,
        p.category,
        p.price,
        p.originalPrice ?? '',
        p.stock,
        p.soldCount,
        p.rating,
        p.isFlashSale ? 'Ya' : 'Tidak',
        p.isHidden ? 'Diarsipkan' : 'Aktif',
      ]),
    ]);

  const pills: { id: StockFilter; label: string; n: number }[] = [
    { id: 'all', label: 'Semua', n: products.length },
    { id: 'low', label: 'Stok Menipis', n: products.filter((p) => p.stock > 0 && p.stock <= low).length },
    { id: 'out', label: 'Habis', n: products.filter((p) => p.stock === 0).length },
    { id: 'flash', label: 'Flash Sale', n: products.filter((p) => p.isFlashSale).length },
    { id: 'hidden', label: 'Diarsipkan', n: products.filter((p) => p.isHidden).length },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { l: 'Total SKU', v: String(products.length) },
          { l: 'Total unit stok', v: String(products.reduce((s, p) => s + p.stock, 0)) },
          { l: 'Nilai stok (harga jual)', v: formatRupiah(totalStockValue) },
          { l: 'Tampil di toko', v: String(products.filter((p) => !p.isHidden).length) },
        ].map((k) => (
          <div key={k.l} className="rounded-2xl border border-zinc-200 bg-white p-3.5">
            <div className="text-[11px] text-zinc-500">{k.l}</div>
            <div className="mt-1 truncate font-display text-lg font-extrabold text-[#141414]">{k.v}</div>
          </div>
        ))}
      </div>

      <div className="ks-panel p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="flex min-w-[200px] flex-1 items-center rounded-xl border border-zinc-200 bg-white px-3 focus-within:border-[#DC2626]">
            <Search className="mr-2 h-4 w-4 shrink-0 text-zinc-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, kategori, SKU…"
              aria-label="Cari produk"
              className="w-full bg-transparent py-2 text-xs focus:outline-none"
            />
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Filter kategori"
            className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 focus:border-[#DC2626] focus:outline-none"
          >
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
            className="btn-primary py-2 text-xs"
          >
            <Plus className="h-4 w-4" /> Tambah Produk
          </button>
        </div>

        <div className="mb-3 flex gap-1.5 overflow-x-auto text-xs">
          {pills.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStockFilter(f.id)}
              className={`shrink-0 rounded-full px-3 py-1 font-semibold cursor-pointer ${
                stockFilter === f.id ? 'bg-[#141414] text-white' : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
              }`}
            >
              {f.label} ({f.n})
            </button>
          ))}
        </div>

        {selected.length > 0 && (
          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-[#141414] px-3 py-2 text-xs text-white fade-up">
            <span className="font-bold">{selected.length} dipilih</span>
            <span className="text-white/30">|</span>
            {[
              { a: 'show', l: 'Tampilkan' },
              { a: 'hide', l: 'Arsipkan' },
              { a: 'flash-on', l: 'Flash Sale ON' },
              { a: 'flash-off', l: 'Flash Sale OFF' },
            ].map((b) => (
              <button
                key={b.a}
                type="button"
                onClick={() => bulk(b.a as 'hide')}
                className="rounded-lg bg-white/10 px-2.5 py-1 font-semibold hover:bg-white/20 cursor-pointer"
              >
                {b.l}
              </button>
            ))}
            <button type="button" onClick={() => bulk('delete')} className="rounded-lg bg-red-600 px-2.5 py-1 font-semibold hover:bg-red-700 cursor-pointer">
              Hapus
            </button>
            <button type="button" onClick={() => setSelected([])} className="ml-auto text-white/60 hover:text-white cursor-pointer">
              Batal
            </button>
          </div>
        )}

        <div className="overflow-x-auto rounded-xl border border-zinc-200">
          <table className="w-full min-w-[820px] text-left text-xs">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="w-8 px-3 py-3">
                  <input
                    type="checkbox"
                    aria-label="Pilih semua"
                    checked={allChecked}
                    onChange={() => setSelected(allChecked ? [] : filtered.map((p) => p.id))}
                    className="h-4 w-4 accent-[#DC2626]"
                  />
                </th>
                <th className="px-3 py-3">Produk</th>
                <th className="px-3 py-3">Harga (Rp)</th>
                <th className="px-3 py-3">Stok</th>
                <th className="px-3 py-3">Terjual</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-3 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-zinc-400">
                    Tidak ada produk pada filter ini.
                  </td>
                </tr>
              )}
              {filtered.map((p) => (
                <tr key={p.id} className={`transition-colors hover:bg-[#FEF2F2]/40 ${p.isHidden ? 'opacity-60' : ''}`}>
                  <td className="px-3 py-3">
                    <input
                      type="checkbox"
                      aria-label={`Pilih ${p.name}`}
                      checked={selected.includes(p.id)}
                      onChange={() => setSelected((s) => (s.includes(p.id) ? s.filter((x) => x !== p.id) : [...s, p.id]))}
                      className="h-4 w-4 accent-[#DC2626]"
                    />
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50">
                        <ProductImage imageUrl={p.imageUrl} visual={p.visual} alt={p.name} fallbackSize="sm" className="!h-10 !w-10" />
                      </div>
                      <div className="min-w-0">
                        <div className="line-clamp-1 max-w-[260px] font-semibold text-[#141414]">{p.name}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] text-zinc-400">
                          {p.source === 'jubelio' && (
                            <span className="rounded bg-sky-100 px-1.5 py-px font-bold text-sky-700">Jubelio</span>
                          )}
                          {p.sku && <span className="font-mono text-zinc-500">{p.sku}</span>}
                          <span>
                            {p.category} · {p.variants.length} varian · ★ {p.rating.toFixed(1)} ({p.reviews.length})
                          </span>
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    {lockReason(p, 'price') ? (
                      <div>
                        <div className="font-bold text-[#DC2626]">{formatRupiah(p.price)}</div>
                        <div className="text-[10px] text-zinc-400">{lockReason(p, 'price')}</div>
                      </div>
                    ) : (
                    <CommitNumber
                      ariaLabel={`Harga ${p.name}`}
                      value={p.price}
                      min={1000}
                      onCommit={(n) => {
                        const orig = p.originalPrice;
                        store.patchProduct(p.id, {
                          price: n,
                          discountPercent: orig && orig > n ? Math.round(((orig - n) / orig) * 100) : undefined,
                        });
                        store.showToast('Harga diperbarui.');
                      }}
                      className="w-28 rounded-xl border border-zinc-200 px-2.5 py-1.5 font-bold text-[#DC2626] focus:border-[#DC2626] focus:outline-none"
                    />
                    )}
                  </td>
                  <td className="px-3 py-3">
                    {lockReason(p, 'stock') ? (
                      <div>
                        <span
                          className={`inline-block rounded-lg px-2 py-0.5 font-bold ${
                            p.stock === 0 ? 'stock-out' : p.stock <= low ? 'stock-low' : 'text-[#141414]'
                          }`}
                        >
                          {p.stock}
                        </span>
                        <div className="text-[10px] text-zinc-400">{lockReason(p, 'stock')}</div>
                      </div>
                    ) : (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label="Kurangi stok"
                        onClick={() => store.patchProduct(p.id, { stock: Math.max(0, p.stock - 1) })}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-200 hover:bg-zinc-100 cursor-pointer"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <CommitNumber
                        ariaLabel={`Stok ${p.name}`}
                        value={p.stock}
                        onCommit={(n) => store.patchProduct(p.id, { stock: n })}
                        className={`w-14 rounded-lg border px-1.5 py-1 text-center font-bold focus:outline-none ${
                          p.stock === 0
                            ? 'border-red-300 bg-red-50 text-red-600'
                            : p.stock <= low
                              ? 'border-amber-300 bg-amber-50 text-amber-700'
                              : 'border-zinc-200 text-[#141414]'
                        }`}
                      />
                      <button
                        type="button"
                        aria-label="Tambah stok"
                        onClick={() => store.patchProduct(p.id, { stock: p.stock + 1 })}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-200 hover:bg-zinc-100 cursor-pointer"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                      {p.stock <= low && (
                        <button
                          type="button"
                          title="Restok cepat +10"
                          onClick={() => {
                            store.patchProduct(p.id, { stock: p.stock + 10 });
                            store.showToast('Stok +10');
                          }}
                          className="rounded-lg bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                        >
                          +10
                        </button>
                      )}
                    </div>
                    )}
                  </td>
                  <td className="px-3 py-3 tabular-nums text-zinc-600">{p.soldCount.toLocaleString('id-ID')}</td>
                  <td className="px-3 py-3">
                    <div className="flex flex-col items-start gap-1">
                      <button
                        type="button"
                        onClick={() => store.patchProduct(p.id, { isHidden: !p.isHidden })}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold cursor-pointer ${
                          p.isHidden ? 'bg-zinc-100 text-zinc-500' : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {p.isHidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                        {p.isHidden ? 'Diarsipkan' : 'Tampil'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          store.patchProduct(p.id, { isFlashSale: !p.isFlashSale, flashStockPercent: p.flashStockPercent ?? 70 })
                        }
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold cursor-pointer ${
                          p.isFlashSale ? 'bg-[#DC2626] text-white' : 'bg-zinc-100 text-zinc-500 hover:bg-zinc-200'
                        }`}
                      >
                        <Zap className="h-3 w-3" />
                        Flash {p.isFlashSale ? 'ON' : 'OFF'}
                      </button>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(p);
                          setModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-700 hover:border-[#DC2626] hover:text-[#DC2626] cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        title="Duplikat"
                        aria-label="Duplikat produk"
                        onClick={() =>
                          store.saveProduct({
                            ...p,
                            id: genId('ks'),
                            name: `${p.name} (Salinan)`,
                            soldCount: 0,
                            soldLabel: 'Baru rilis',
                            reviews: [],
                            isHidden: true,
                            // Salinan = produk baru: SKU & tautan Jubelio tidak ikut disalin
                            sku: undefined,
                            variantOptions: p.variantOptions?.map((v) => ({ ...v, sku: undefined, externalId: undefined })),
                            source: 'manual',
                            externalIds: undefined,
                            syncedAt: undefined,
                          })
                        }
                        className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 cursor-pointer"
                      >
                        <Copy className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        title="Hapus"
                        aria-label="Hapus produk"
                        onClick={() => handleDelete(p)}
                        className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[11px] text-zinc-400">
          Tip: ubah harga/stok langsung di tabel lalu tekan Enter. Salinan produk dibuat dalam status diarsipkan.
        </p>
      </div>

      <AdminProductModal
        isOpen={modalOpen}
        editingProduct={editing}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
        onSave={store.saveProduct}
      />
    </div>
  );
};
