import React, { useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { PAYMENT_OPTIONS, type ManualOrderPayload } from '../../types/shop';
import { formatRupiah } from '../../data/catalog';
import type { Store } from '../../store/useStore';

interface Line {
  key: number;
  name: string;
  detail: string;
  quantity: string;
  price: string;
}

let nextKey = 1;
const emptyLine = (): Line => ({ key: nextKey++, name: '', detail: '', quantity: '1', price: '' });
/** "1.250.000" / "1250000" → 1250000 */
const toNumber = (v: string) => Number(v.replace(/\D/g, '')) || 0;

const Label: React.FC<{ htmlFor?: string; children: React.ReactNode; hint?: string }> = ({ htmlFor, children, hint }) => (
  <label htmlFor={htmlFor} className="mb-1 block text-xs font-semibold text-zinc-700">
    {children} {hint && <span className="font-normal text-zinc-400">{hint}</span>}
  </label>
);

/**
 * Form untuk mencatat pesanan custom yang sudah deal lewat WhatsApp,
 * supaya masuk ke Antrean Custom dan bisa dipantau sampai selesai.
 */
export const ManualOrderModal: React.FC<{ store: Store; onClose: () => void }> = ({ store, onClose }) => {
  const [buyerName, setBuyerName] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [buyerAddress, setBuyerAddress] = useState('');
  const [lines, setLines] = useState<Line[]>(() => [emptyLine()]);
  const [shipping, setShipping] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Belum ditentukan');
  const [status, setStatus] = useState<NonNullable<ManualOrderPayload['status']>>('Diproses');
  const [adminNote, setAdminNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !saving && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, saving]);

  const setLine = (key: number, patch: Partial<Line>) => setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const subtotal = lines.reduce((s, l) => s + toNumber(l.price) * (Number(l.quantity) || 0), 0);
  const total = subtotal + toNumber(shipping);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError('');
    setSaving(true);
    try {
      await store.createManualOrder({
        buyerName: buyerName.trim(),
        buyerPhone: buyerPhone.trim(),
        buyerAddress: buyerAddress.trim() || undefined,
        items: lines.map((l) => ({
          name: l.name.trim(),
          detail: l.detail.trim() || undefined,
          quantity: Number(l.quantity) || 1,
          price: toNumber(l.price),
        })),
        shippingCost: toNumber(shipping),
        paymentMethod,
        status,
        adminNote: adminNote.trim() || undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pesanan.');
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm sm:p-5" onClick={() => !saving && onClose()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Catat pesanan custom"
        className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-zinc-200 bg-white px-5 py-4">
          <div>
            <h2 className="font-display text-base font-extrabold text-[#141414] sm:text-lg">Catat Pesanan Custom</h2>
            <p className="text-[11px] text-zinc-500">Untuk pesanan yang sudah deal lewat WhatsApp</p>
          </div>
          <button
            type="button"
            aria-label="Tutup"
            onClick={onClose}
            disabled={saving}
            className="rounded-full p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={submit} className="space-y-5 p-5">
          {/* Pembeli */}
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="mo-name">Nama pembeli *</Label>
              <input id="mo-name" required maxLength={80} value={buyerName} onChange={(e) => setBuyerName(e.target.value)} className="ks-input" placeholder="Nama sesuai chat WA" />
            </div>
            <div>
              <Label htmlFor="mo-phone">No. WhatsApp *</Label>
              <input
                id="mo-phone"
                required
                type="tel"
                inputMode="tel"
                maxLength={20}
                pattern="[+]?[0-9][0-9\-\s]{8,18}"
                title="Contoh: 0812-3456-7890"
                value={buyerPhone}
                onChange={(e) => setBuyerPhone(e.target.value)}
                className="ks-input"
                placeholder="08xx-xxxx-xxxx"
              />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="mo-address" hint="(opsional — bisa diisi nanti lewat catatan)">Alamat pengiriman</Label>
              <textarea id="mo-address" rows={2} maxLength={400} value={buyerAddress} onChange={(e) => setBuyerAddress(e.target.value)} className="ks-input resize-none" placeholder="Jalan, kecamatan, kota/kabupaten" />
            </div>
          </section>

          {/* Barang */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#141414]">Barang custom</h3>
              <button
                type="button"
                onClick={() => setLines((prev) => [...prev, emptyLine()])}
                disabled={lines.length >= 20}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#DC2626] hover:underline disabled:opacity-40 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Tambah barang
              </button>
            </div>
            {lines.map((l, i) => (
              <div key={l.key} className="space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-zinc-500">Barang #{i + 1}</span>
                  {lines.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Hapus barang #${i + 1}`}
                      onClick={() => setLines((prev) => prev.filter((x) => x.key !== l.key))}
                      className="rounded-md p-1 text-zinc-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <div>
                  <Label htmlFor={`mo-item-${l.key}`}>Nama barang *</Label>
                  <input
                    id={`mo-item-${l.key}`}
                    required
                    maxLength={200}
                    value={l.name}
                    onChange={(e) => setLine(l.key, { name: e.target.value })}
                    className="ks-input bg-white"
                    placeholder="mis. Sangkar Murai Custom No. 2"
                  />
                </div>
                <div>
                  <Label htmlFor={`mo-detail-${l.key}`} hint="(model, ukuran, warna, motif, nama/logo…)">Detail custom</Label>
                  <textarea
                    id={`mo-detail-${l.key}`}
                    rows={3}
                    maxLength={1000}
                    value={l.detail}
                    onChange={(e) => setLine(l.key, { detail: e.target.value })}
                    className="ks-input resize-y bg-white"
                    placeholder={'- Ukuran: No. 2 (Ø 55 cm)\n- Warna: hitam doff, ruji stabilo\n- Ukir nama: "MR. BEJO"'}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor={`mo-qty-${l.key}`}>Jumlah *</Label>
                    <input
                      id={`mo-qty-${l.key}`}
                      required
                      type="number"
                      min={1}
                      max={99}
                      value={l.quantity}
                      onChange={(e) => setLine(l.key, { quantity: e.target.value })}
                      className="ks-input bg-white"
                    />
                  </div>
                  <div>
                    <Label htmlFor={`mo-price-${l.key}`}>Harga satuan (Rp) *</Label>
                    <input
                      id={`mo-price-${l.key}`}
                      required
                      inputMode="numeric"
                      value={l.price}
                      onChange={(e) => {
                        const n = toNumber(e.target.value);
                        setLine(l.key, { price: n ? n.toLocaleString('id-ID') : '' });
                      }}
                      className="ks-input bg-white"
                      placeholder="1.250.000"
                    />
                  </div>
                </div>
              </div>
            ))}
          </section>

          {/* Pembayaran & status */}
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <Label htmlFor="mo-ship" hint="(opsional)">Ongkir (Rp)</Label>
              <input
                id="mo-ship"
                inputMode="numeric"
                value={shipping}
                onChange={(e) => {
                  const n = toNumber(e.target.value);
                  setShipping(n ? n.toLocaleString('id-ID') : '');
                }}
                className="ks-input"
                placeholder="0"
              />
            </div>
            <div>
              <Label htmlFor="mo-pay">Pembayaran</Label>
              <select id="mo-pay" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className="ks-input">
                {PAYMENT_OPTIONS.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="mo-status">Status awal</Label>
              <select id="mo-status" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="ks-input">
                <option value="Diproses">Diproses (sudah deal)</option>
                <option value="Menunggu Konfirmasi">Menunggu Konfirmasi</option>
              </select>
            </div>
            <div className="sm:col-span-3">
              <Label htmlFor="mo-note" hint="(hanya terlihat admin)">Catatan internal</Label>
              <textarea id="mo-note" rows={2} maxLength={1000} value={adminNote} onChange={(e) => setAdminNote(e.target.value)} className="ks-input resize-none" placeholder="mis. DP 50% sudah masuk, estimasi selesai 2 minggu" />
            </div>
          </section>

          <div className="sticky bottom-0 -mx-5 -mb-5 border-t border-zinc-200 bg-white px-5 py-4">
            {error && (
              <p role="alert" className="mb-2 text-xs font-semibold text-red-600">
                {error}
              </p>
            )}
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] text-zinc-500">Total{toNumber(shipping) ? ' (termasuk ongkir)' : ''}</div>
                <div className="font-display text-lg font-extrabold text-[#DC2626]">{formatRupiah(total)}</div>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={onClose} disabled={saving} className="rounded-xl border border-zinc-200 px-4 py-2.5 text-xs font-semibold text-zinc-600 hover:bg-zinc-50 cursor-pointer">
                  Batal
                </button>
                <button type="submit" disabled={saving} className="btn-primary px-5 py-2.5 text-xs disabled:opacity-60">
                  {saving ? 'Menyimpan…' : 'Simpan Pesanan'}
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
