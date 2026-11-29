import React, { useState } from 'react';
import { Pencil, Plus, TicketPercent, Trash2, X } from 'lucide-react';
import type { Voucher } from '../../types/shop';
import { formatRupiah } from '../../data/catalog';
import { todayISO } from '../../lib/utils';
import type { Store } from '../../store/useStore';
import { useConfirm } from '../ui/confirm-context';

const EMPTY = {
  code: '',
  title: '',
  type: 'flat' as Voucher['discountType'],
  value: '25000',
  minSpend: '200000',
  maxDiscount: '',
  quota: '',
  expiresAt: '',
};

const describe = (v: Voucher) =>
  `${v.discountType === 'percent' ? `Diskon ${v.value}%` : `Potongan ${formatRupiah(v.value)}`}${
    v.discountType === 'percent' && v.maxDiscount ? ` (maks. ${formatRupiah(v.maxDiscount)})` : ''
  } · min. belanja ${formatRupiah(v.minSpend)}`;

export const VouchersTab: React.FC<{ store: Store }> = ({ store }) => {
  const { vouchers, orders } = store;
  const confirm = useConfirm();
  const [form, setForm] = useState(EMPTY);
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [error, setError] = useState('');

  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const startEdit = (v: Voucher) => {
    setEditingCode(v.code);
    setError('');
    setForm({
      code: v.code,
      title: v.title,
      type: v.discountType,
      value: String(v.value),
      minSpend: String(v.minSpend),
      maxDiscount: v.maxDiscount ? String(v.maxDiscount) : '',
      quota: v.quota ? String(v.quota) : '',
      expiresAt: v.expiresAt ?? '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const reset = () => {
    setEditingCode(null);
    setForm(EMPTY);
    setError('');
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = form.code.trim().toUpperCase().replace(/\s+/g, '');
    const value = Number(form.value) || 0;
    if (!/^[A-Z0-9_-]{3,20}$/.test(code)) return setError('Kode 3–20 karakter, hanya huruf/angka/-/_.');
    if (code !== editingCode && vouchers.some((v) => v.code === code)) return setError('Kode voucher sudah dipakai.');
    if (value <= 0) return setError('Nilai diskon harus lebih dari 0.');
    if (form.type === 'percent' && value > 100) return setError('Diskon persen maksimal 100%.');
    const existing = vouchers.find((v) => v.code === editingCode);
    const v: Voucher = {
      code,
      title: form.title.trim(),
      discountType: form.type,
      value,
      minSpend: Math.max(0, Number(form.minSpend) || 0),
      maxDiscount: Number(form.maxDiscount) > 0 ? Number(form.maxDiscount) : undefined,
      quota: Number(form.quota) > 0 ? Number(form.quota) : undefined,
      expiresAt: form.expiresAt || undefined,
      isActive: existing?.isActive ?? true,
      usedCount: existing?.usedCount ?? 0,
      description: '',
    };
    v.description = describe(v);
    try {
      await store.saveVoucher(v, editingCode ?? undefined);
      reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan voucher.');
    }
  };

  const revenueByVoucher = (code: string) =>
    orders.filter((o) => o.voucherCode === code && o.status !== 'Dibatalkan').reduce((s, o) => s + o.discount, 0);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <form onSubmit={submit} className="ks-panel h-fit space-y-3 p-5 lg:col-span-5">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 font-display text-sm font-extrabold text-[#141414]">
            <TicketPercent className="h-5 w-5 text-[#DC2626]" />
            {editingCode ? `Edit Voucher ${editingCode}` : 'Buat Voucher Baru'}
          </h3>
          {editingCode && (
            <button type="button" onClick={reset} aria-label="Batal edit" className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{error}</p>}
        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <label className="col-span-1">
            <span className="text-[11px] font-bold text-zinc-600">Kode</span>
            <input required value={form.code} onChange={set('code')} placeholder="SOGONJUARA" className="ks-input mt-1 py-1.5 text-xs uppercase" />
          </label>
          <label>
            <span className="text-[11px] font-bold text-zinc-600">Tipe</span>
            <select value={form.type} onChange={set('type')} className="ks-input mt-1 py-1.5 text-xs">
              <option value="flat">Nominal (Rp)</option>
              <option value="percent">Persen (%)</option>
            </select>
          </label>
          <label className="col-span-2">
            <span className="text-[11px] font-bold text-zinc-600">Judul Promo</span>
            <input required value={form.title} onChange={set('title')} placeholder="Diskon Spesial Helopet" className="ks-input mt-1 py-1.5 text-xs" />
          </label>
          <label>
            <span className="text-[11px] font-bold text-zinc-600">{form.type === 'percent' ? 'Diskon (%)' : 'Potongan (Rp)'}</span>
            <input type="number" min={1} value={form.value} onChange={set('value')} className="ks-input mt-1 py-1.5 text-xs" />
          </label>
          <label>
            <span className="text-[11px] font-bold text-zinc-600">Min. Belanja (Rp)</span>
            <input type="number" min={0} value={form.minSpend} onChange={set('minSpend')} className="ks-input mt-1 py-1.5 text-xs" />
          </label>
          {form.type === 'percent' && (
            <label>
              <span className="text-[11px] font-bold text-zinc-600">Maks. Potongan (Rp)</span>
              <input type="number" min={0} value={form.maxDiscount} onChange={set('maxDiscount')} placeholder="Tanpa batas" className="ks-input mt-1 py-1.5 text-xs" />
            </label>
          )}
          <label>
            <span className="text-[11px] font-bold text-zinc-600">Kuota Pemakaian</span>
            <input type="number" min={0} value={form.quota} onChange={set('quota')} placeholder="Tanpa batas" className="ks-input mt-1 py-1.5 text-xs" />
          </label>
          <label>
            <span className="text-[11px] font-bold text-zinc-600">Berlaku Sampai</span>
            <input type="date" min={todayISO()} value={form.expiresAt} onChange={set('expiresAt')} className="ks-input mt-1 py-1.5 text-xs" />
          </label>
        </div>
        <button type="submit" className="btn-primary w-full py-2 text-xs">
          {editingCode ? 'Simpan Perubahan' : (
            <>
              <Plus className="h-3.5 w-3.5" /> Tambah Voucher
            </>
          )}
        </button>
      </form>

      <div className="space-y-2 lg:col-span-7">
        {vouchers.length === 0 && <div className="ks-panel p-10 text-center text-xs text-zinc-400">Belum ada voucher.</div>}
        {vouchers.map((v) => {
          const expired = Boolean(v.expiresAt && v.expiresAt < todayISO());
          const quotaOut = Boolean(v.quota && (v.usedCount ?? 0) >= v.quota);
          const state = v.isActive === false ? 'Nonaktif' : expired ? 'Kedaluwarsa' : quotaOut ? 'Kuota habis' : 'Aktif';
          const ok = state === 'Aktif';
          return (
            <div key={v.code} className="ks-panel flex flex-wrap items-center gap-3 p-4 text-xs">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-dashed border-[#DC2626]/40 bg-[#FEF2F2] text-[#DC2626]">
                <TicketPercent className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display font-extrabold text-[#DC2626]">{v.code}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${ok ? 'bg-emerald-50 text-emerald-700' : 'bg-zinc-100 text-zinc-500'}`}>
                    {state}
                  </span>
                </div>
                <div className="mt-0.5 font-semibold text-zinc-700">{v.title}</div>
                <div className="text-[11px] text-zinc-500">{describe(v)}</div>
                <div className="mt-1 text-[10px] text-zinc-400">
                  Dipakai {v.usedCount ?? 0}
                  {v.quota ? `/${v.quota}` : ''}× · Total potongan {formatRupiah(revenueByVoucher(v.code))}
                  {v.expiresAt ? ` · s/d ${new Date(v.expiresAt).toLocaleDateString('id-ID', { dateStyle: 'medium' })}` : ''}
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => store.toggleVoucher(v.code)}
                  className="rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-semibold hover:bg-zinc-50 cursor-pointer"
                >
                  {v.isActive === false ? 'Aktifkan' : 'Matikan'}
                </button>
                <button type="button" aria-label="Edit voucher" onClick={() => startEdit(v)} className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 cursor-pointer">
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Hapus voucher"
                  onClick={async () => {
                    if (await confirm({ title: `Hapus voucher ${v.code}?`, confirmLabel: 'Hapus', danger: true })) store.deleteVoucher(v.code);
                  }}
                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
