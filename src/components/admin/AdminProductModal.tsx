import React, { useEffect, useRef, useState } from 'react';
import { X, Save, Plus, Trash2, ImagePlus, Loader2, Link2 } from 'lucide-react';
import { genId, soldLabelFor } from '../../lib/utils';
import { resizeImageFile } from '../../lib/image';
import { api } from '../../lib/api';
import type { CageVisualConfig, Product, ProductVariant } from '../../types/shop';
import { getVariantOptions, normalizeProduct } from '../../lib/product';
import { CATEGORIES } from '../../data/catalog';

interface AdminProductModalProps {
  isOpen: boolean;
  editingProduct: Product | null;
  onClose: () => void;
  onSave: (product: Product) => void;
}

/** Ilustrasi cadangan (hanya tampil bila produk belum punya foto) */
const FALLBACK_VISUAL: CageVisualConfig = {
  shape: 'kapsul',
  frameColor: '#1E293B',
  barColor: '#94A3B8',
  tebokColor: '#B91C1C',
  accentColor: '#F59E0B',
  motif: 'polos',
};

interface VariantRow {
  name: string;
  sku: string;
  price: string;
  stock: string;
  externalId?: string;
  barcode?: string;
}

const toRows = (p: Product | null): VariantRow[] => {
  if (!p) return [];
  const opts = getVariantOptions(p);
  // Produk tanpa varian disimpan sebagai ['Standar'] → tampilkan tabel kosong
  if (opts.length === 1 && opts[0].name === 'Standar' && !opts[0].sku && opts[0].price === undefined && opts[0].stock === undefined) return [];
  return opts.map((v) => ({
    name: v.name,
    sku: v.sku ?? '',
    price: v.price !== undefined ? String(v.price) : '',
    stock: v.stock !== undefined ? String(v.stock) : '',
    externalId: v.externalId,
    barcode: v.barcode,
  }));
};

const numOrUndef = (s: string): number | undefined => (s.trim() === '' ? undefined : Math.max(0, Math.round(Number(s) || 0)));

const Label: React.FC<{ children: React.ReactNode; hint?: string }> = ({ children, hint }) => (
  <label className="text-xs font-bold text-zinc-700">
    {children}
    {hint && <span className="ml-1 font-normal text-zinc-400">{hint}</span>}
  </label>
);

export const AdminProductModal: React.FC<AdminProductModalProps> = ({ isOpen, editingProduct, onClose, onSave }) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<Product['category']>('Aksesoris & Merch');
  const [price, setPrice] = useState('');
  const [originalPrice, setOriginalPrice] = useState('');
  const [stock, setStock] = useState('10');
  const [variantRows, setVariantRows] = useState<VariantRow[]>([]);
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [brand, setBrand] = useState('');
  const [description, setDescription] = useState('');
  const [specs, setSpecs] = useState<{ label: string; value: string }[]>([]);
  const [weight, setWeight] = useState('');
  const [soldCount, setSoldCount] = useState('0');
  const [badge, setBadge] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [tokopediaUrl, setTokopediaUrl] = useState('');
  const [isFlashSale, setIsFlashSale] = useState(false);
  const [isHidden, setIsHidden] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [showUrlInput, setShowUrlInput] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const p = editingProduct;
    setName(p?.name ?? '');
    setCategory(p?.category ?? 'Aksesoris & Merch');
    setPrice(p ? String(p.price) : '');
    setOriginalPrice(p?.originalPrice ? String(p.originalPrice) : '');
    setStock(p ? String(p.stock) : '10');
    setVariantRows(toRows(p));
    setSku(p?.sku ?? '');
    setBarcode(p?.barcode ?? '');
    setBrand(p?.brand ?? '');
    setDescription(p?.description ?? '');
    setSpecs(p ? p.specs.map((s) => ({ ...s })) : []);
    setWeight(p?.weightGram ? String(p.weightGram) : '');
    setSoldCount(p ? String(p.soldCount) : '0');
    setBadge(p?.badge ?? '');
    setImageUrl(p?.imageUrl ?? '');
    setTokopediaUrl(p?.tokopediaUrl ?? '');
    setIsFlashSale(Boolean(p?.isFlashSale));
    setIsHidden(Boolean(p?.isHidden));
    setUploadError('');
    setShowUrlInput(false);
  }, [isOpen, editingProduct]);

  if (!isOpen) return null;

  /** Produk dari Jubelio: nama, SKU, harga, stok & varian dikelola Jubelio (akan tertimpa saat sinkron) */
  const managed = editingProduct?.source === 'jubelio';
  const namedRows = variantRows.filter((r) => r.name.trim());
  const variantStockSum =
    namedRows.length > 0 && namedRows.every((r) => r.stock.trim() !== '')
      ? namedRows.reduce((s, r) => s + (Number(r.stock) || 0), 0)
      : null;

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setUploadError('');
    try {
      const dataUrl = await resizeImageFile(file);
      const { url } = await api.admin.upload(dataUrl);
      setImageUrl(url);
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : 'Gagal mengunggah foto.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (uploading) return;
    const priceNum = Math.max(0, Math.round(Number(price) || 0));
    const origNum = Math.max(0, Math.round(Number(originalPrice) || 0));
    const variantOptions: ProductVariant[] = variantRows
      .filter((r) => r.name.trim())
      .map((r) => ({
        name: r.name.trim(),
        sku: r.sku.trim() || undefined,
        price: numOrUndef(r.price),
        stock: numOrUndef(r.stock),
        externalId: r.externalId,
        barcode: r.barcode,
      }));
    const sold = Math.max(0, Number(soldCount) || 0);

    const payload: Product = {
      // Pertahankan field lain (rating, ulasan, pre-order, dll.) dari produk yang diedit
      ...(editingProduct ?? {}),
      id: editingProduct ? editingProduct.id : genId('ks'),
      name: name.trim(),
      category,
      price: priceNum,
      originalPrice: origNum > priceNum ? origNum : undefined,
      discountPercent: origNum > priceNum ? Math.round(((origNum - priceNum) / origNum) * 100) : undefined,
      stock: Math.max(0, Math.round(Number(stock) || 0)),
      rating: editingProduct?.rating ?? 5,
      soldCount: sold,
      soldLabel: soldLabelFor(sold),
      location: editingProduct?.location ?? 'Kab. Tulungagung',
      badge: (badge as Product['badge']) || undefined,
      isFlashSale,
      flashStockPercent: isFlashSale ? (editingProduct?.flashStockPercent ?? 75) : undefined,
      isHidden,
      weightGram: Number(weight) > 0 ? Number(weight) : undefined,
      material: editingProduct?.material ?? '-',
      variants: variantOptions.length > 0 ? variantOptions.map((v) => v.name) : ['Standar'],
      variantOptions: variantOptions.length > 0 ? variantOptions : undefined,
      sku: sku.trim() || undefined,
      barcode: barcode.trim() || undefined,
      brand: brand.trim() || undefined,
      source: editingProduct?.source ?? 'manual',
      description: description.trim(),
      specs: specs.map((s) => ({ label: s.label.trim(), value: s.value.trim() })).filter((s) => s.label && s.value),
      imageUrl: imageUrl.trim() || undefined,
      tokopediaUrl: tokopediaUrl.trim() || undefined,
      visual: editingProduct?.visual ?? FALLBACK_VISUAL,
      reviews: editingProduct?.reviews ?? [],
    };

    onSave(normalizeProduct(payload));
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm sm:p-5" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={editingProduct ? 'Edit produk' : 'Tambah produk'}
        className="relative max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white shadow-2xl fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-zinc-200 bg-white px-5 py-4">
          <div>
            <h2 className="font-display text-base font-extrabold text-[#141414] sm:text-lg">
              {editingProduct ? 'Edit Produk' : 'Tambah Produk Baru'}
            </h2>
            <p className="text-[11px] text-zinc-500">Foto, nama, harga, stok & detail produk</p>
          </div>
          <button
            type="button"
            aria-label="Tutup"
            onClick={onClose}
            className="rounded-full p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-5 p-5 lg:grid-cols-12">
          {/* Foto */}
          <div className="space-y-2 lg:col-span-4">
            <Label>Foto Produk</Label>
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void handleFile(e.dataTransfer.files?.[0]);
              }}
              className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-zinc-300 bg-zinc-50"
            >
              {imageUrl ? (
                <>
                  <img src={imageUrl} alt="Foto produk" className="h-full w-full object-cover" />
                  <div className="absolute bottom-2 right-2 flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="rounded-lg bg-white/95 px-2.5 py-1.5 text-[11px] font-bold text-zinc-700 shadow hover:bg-white cursor-pointer"
                    >
                      Ganti
                    </button>
                    <button
                      type="button"
                      onClick={() => setImageUrl('')}
                      className="rounded-lg bg-white/95 px-2.5 py-1.5 text-[11px] font-bold text-red-600 shadow hover:bg-white cursor-pointer"
                    >
                      Hapus
                    </button>
                  </div>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="flex h-full w-full flex-col items-center justify-center gap-2 text-zinc-500 hover:bg-zinc-100 cursor-pointer"
                >
                  <ImagePlus className="h-9 w-9 text-zinc-400" />
                  <span className="text-xs font-bold">Pilih / seret foto ke sini</span>
                  <span className="text-[10px] text-zinc-400">JPG, PNG, WEBP</span>
                </button>
              )}
              {uploading && (
                <div className="absolute inset-0 flex items-center justify-center bg-white/80">
                  <Loader2 className="h-7 w-7 animate-spin text-[#DC2626]" />
                </div>
              )}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => void handleFile(e.target.files?.[0])}
            />
            {uploadError && <p className="text-[11px] font-semibold text-red-600">{uploadError}</p>}
            {showUrlInput ? (
              <input
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://… atau /products/…"
                aria-label="Link foto"
                className="ks-input py-1.5 text-xs"
              />
            ) : (
              <button
                type="button"
                onClick={() => setShowUrlInput(true)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-500 hover:text-[#DC2626] cursor-pointer"
              >
                <Link2 className="h-3 w-3" /> atau tempel link foto
              </button>
            )}
          </div>

          {/* Data produk */}
          <div className="space-y-3.5 lg:col-span-8">
            {managed && (
              <div className="rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-sky-900">
                <strong>Dikelola Jubelio.</strong> Nama, SKU, harga, stok & varian diperbarui otomatis dari Jubelio — ubah di Jubelio.
                Foto, kategori, deskripsi & label tetap bisa diubah di sini.
              </div>
            )}
            <div>
              <Label>Nama Produk *</Label>
              <input
                required
                disabled={managed}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Kerodong Murai Printing Double Layer"
                className="ks-input mt-1"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label>Kategori</Label>
                <select value={category} onChange={(e) => setCategory(e.target.value as Product['category'])} className="ks-input mt-1">
                  {CATEGORIES.filter((c) => c.id !== 'Semua').map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label hint="(kode barang, untuk Jubelio)">SKU</Label>
                <input
                  value={sku}
                  onChange={(e) => setSku(e.target.value.toUpperCase())}
                  disabled={managed}
                  placeholder="mis. KRD-MURAI-01"
                  className="ks-input mt-1 font-mono uppercase disabled:bg-zinc-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label>Harga (Rp) *</Label>
                <input
                  required
                  disabled={managed}
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="150000"
                  className="ks-input mt-1 font-bold text-[#DC2626]"
                />
              </div>
              <div>
                <Label hint="(promo)">Harga Coret</Label>
                <input
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={originalPrice}
                  onChange={(e) => setOriginalPrice(e.target.value)}
                  placeholder="Kosongkan"
                  className="ks-input mt-1"
                />
              </div>
              <div>
                <Label>Stok *</Label>
                <input
                  required
                  disabled={managed || variantStockSum !== null}
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={variantStockSum !== null ? String(variantStockSum) : stock}
                  onChange={(e) => setStock(e.target.value)}
                  title={variantStockSum !== null ? 'Dihitung otomatis dari stok tiap varian' : undefined}
                  className="ks-input mt-1 font-bold disabled:bg-zinc-100"
                />
              </div>
            </div>

            {/* Varian */}
            <div>
              <div className="flex items-center justify-between">
                <Label hint="(opsional — warna, ukuran, motif)">Varian</Label>
                {!managed && (
                  <button
                    type="button"
                    onClick={() => setVariantRows((r) => [...r, { name: '', sku: '', price: '', stock: '' }])}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#DC2626] hover:underline cursor-pointer"
                  >
                    <Plus className="h-3 w-3" /> Tambah varian
                  </button>
                )}
              </div>
              {variantRows.length === 0 ? (
                <p className="mt-1 rounded-lg bg-zinc-50 px-3 py-2 text-[11px] text-zinc-500">
                  Tanpa varian. Tambahkan bila produk punya pilihan warna/ukuran dengan SKU, harga atau stok berbeda.
                </p>
              ) : (
                <div className="mt-1 overflow-x-auto rounded-xl border border-zinc-200">
                  <table className="w-full min-w-[520px] text-xs">
                    <thead className="bg-zinc-50 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                      <tr>
                        <th className="px-2 py-2 text-left">Nama varian *</th>
                        <th className="px-2 py-2 text-left">SKU</th>
                        <th className="px-2 py-2 text-left">Harga (kosong = harga utama)</th>
                        <th className="px-2 py-2 text-left">Stok</th>
                        <th className="w-8" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {variantRows.map((r, i) => {
                        const set = (k: keyof VariantRow) => (e: React.ChangeEvent<HTMLInputElement>) =>
                          setVariantRows((rows) =>
                            rows.map((x, j) => (j === i ? { ...x, [k]: k === 'sku' ? e.target.value.toUpperCase() : e.target.value } : x))
                          );
                        return (
                          <tr key={i}>
                            <td className="p-1.5">
                              <input value={r.name} onChange={set('name')} disabled={managed} placeholder="mis. Merah - L" aria-label="Nama varian" className="ks-input py-1.5 text-xs disabled:bg-zinc-100" />
                            </td>
                            <td className="p-1.5">
                              <input value={r.sku} onChange={set('sku')} disabled={managed} placeholder="SKU varian" aria-label="SKU varian" className="ks-input py-1.5 font-mono text-xs uppercase disabled:bg-zinc-100" />
                            </td>
                            <td className="p-1.5">
                              <input value={r.price} onChange={set('price')} disabled={managed} type="number" min={0} placeholder={price || '—'} aria-label="Harga varian" className="ks-input py-1.5 text-xs disabled:bg-zinc-100" />
                            </td>
                            <td className="p-1.5">
                              <input value={r.stock} onChange={set('stock')} disabled={managed} type="number" min={0} placeholder="—" aria-label="Stok varian" className="ks-input w-20 py-1.5 text-xs disabled:bg-zinc-100" />
                            </td>
                            <td className="p-1.5">
                              {!managed && (
                                <button
                                  type="button"
                                  aria-label="Hapus varian"
                                  onClick={() => setVariantRows((rows) => rows.filter((_, j) => j !== i))}
                                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              {variantStockSum !== null && (
                <p className="mt-1 text-[10px] text-zinc-400">Stok total = jumlah stok semua varian ({variantStockSum}).</p>
              )}
            </div>

            <div>
              <Label>Deskripsi / Detail Produk</Label>
              <textarea
                rows={6}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={'Tulis detail produk bebas, misalnya:\n- Ukuran / diameter\n- Bahan\n- Kelengkapan\n- Pilihan warna'}
                className="ks-input mt-1 resize-y"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <Label hint="(opsional, tampil sebagai tabel)">Spesifikasi</Label>
                <button
                  type="button"
                  onClick={() => setSpecs((s) => [...s, { label: '', value: '' }])}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#DC2626] hover:underline cursor-pointer"
                >
                  <Plus className="h-3 w-3" /> Tambah baris
                </button>
              </div>
              {specs.length > 0 && (
                <div className="mt-1 space-y-1.5">
                  {specs.map((s, i) => (
                    <div key={i} className="flex gap-1.5">
                      <input
                        value={s.label}
                        onChange={(e) => setSpecs((arr) => arr.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                        placeholder="mis. Ukuran"
                        aria-label="Label spesifikasi"
                        className="ks-input w-2/5 py-1.5 text-xs"
                      />
                      <input
                        value={s.value}
                        onChange={(e) => setSpecs((arr) => arr.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))}
                        placeholder="mis. 33 cm"
                        aria-label="Nilai spesifikasi"
                        className="ks-input flex-1 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        aria-label="Hapus baris"
                        onClick={() => setSpecs((arr) => arr.filter((_, j) => j !== i))}
                        className="rounded-lg px-2 text-zinc-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <details className="rounded-xl border border-zinc-200 px-4 py-3 text-xs">
              <summary className="cursor-pointer font-bold text-zinc-700">Pengaturan lain (opsional)</summary>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <Label>Berat Kirim (gram)</Label>
                  <input type="number" min={0} value={weight} onChange={(e) => setWeight(e.target.value)} className="ks-input mt-1" />
                </div>
                <div>
                  <Label>Jumlah Terjual (tampilan)</Label>
                  <input type="number" min={0} value={soldCount} onChange={(e) => setSoldCount(e.target.value)} className="ks-input mt-1" />
                </div>
                <div>
                  <Label>Label</Label>
                  <select value={badge} onChange={(e) => setBadge(e.target.value)} className="ks-input mt-1">
                    <option value="">Tanpa label</option>
                    <option value="Terlaris">Terlaris</option>
                    <option value="Lomba">Lomba</option>
                    <option value="Star+">Star+</option>
                    <option value="Mall">Mall</option>
                  </select>
                </div>
                <div>
                  <Label>Merek</Label>
                  <input value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="mis. Kicau Series" className="ks-input mt-1" />
                </div>
                <div>
                  <Label>Barcode</Label>
                  <input value={barcode} onChange={(e) => setBarcode(e.target.value)} disabled={managed} className="ks-input mt-1 font-mono disabled:bg-zinc-100" />
                </div>
                <div>
                  <Label>Link Tokopedia</Label>
                  <input
                    value={tokopediaUrl}
                    onChange={(e) => setTokopediaUrl(e.target.value)}
                    placeholder="https://www.tokopedia.com/…"
                    className="ks-input mt-1"
                  />
                </div>
                <label className="flex items-center gap-2 font-semibold text-zinc-700 cursor-pointer">
                  <input type="checkbox" checked={isFlashSale} onChange={(e) => setIsFlashSale(e.target.checked)} className="h-4 w-4 accent-[#DC2626]" />
                  Tampilkan di Flash Sale (promo)
                </label>
              </div>
            </details>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3">
              <label className="flex items-center gap-2 text-xs font-bold text-zinc-800 cursor-pointer">
                <input type="checkbox" checked={isHidden} onChange={(e) => setIsHidden(e.target.checked)} className="h-4 w-4 accent-[#DC2626]" />
                Arsipkan (sembunyikan dari toko)
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-zinc-300 bg-white px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                >
                  Batal
                </button>
                <button type="submit" disabled={uploading} className="btn-primary disabled:opacity-60">
                  <Save className="h-4 w-4" />
                  {editingProduct ? 'Simpan Perubahan' : 'Simpan Produk'}
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
