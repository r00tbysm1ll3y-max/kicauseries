import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  Download,
  FileText,
  MessageCircle,
  Plus,
  Printer,
  Search,
  StickyNote,
  Trash2,
  Truck,
  Wallet,
} from 'lucide-react';
import { ORDER_STATUSES, PAYMENT_OPTIONS, type OrderStatus, type StoreOrder } from '../../types/shop';
import { formatRupiah } from '../../data/catalog';
import { waLink } from '../../lib/utils';
import { downloadCsv } from '../../lib/download';
import type { Store } from '../../store/useStore';
import { useConfirm } from '../ui/confirm-context';
import { OrderStatusTimeline, StatusBadge } from '../OrderStatusTimeline';
import { printInvoice, printShippingLabels } from './invoice';
import { ManualOrderModal } from './ManualOrderModal';

const COURIERS = ['JNE', 'J&T Cargo', 'Indah Cargo', 'SiCepat', 'Pos Indonesia', 'Lion Parcel', 'Ambil di Toko'];

const NEXT: Partial<Record<OrderStatus, { to: OrderStatus; label: string }>> = {
  'Menunggu Konfirmasi': { to: 'Diproses', label: 'Deal — Proses Pesanan' },
  Diproses: { to: 'Dikirim', label: 'Tandai Dikirim' },
  Dikirim: { to: 'Selesai', label: 'Tandai Selesai' },
};

const OrderCard: React.FC<{ order: StoreOrder; store: Store }> = ({ order, store }) => {
  const confirm = useConfirm();
  const { settings } = store;
  const [open, setOpen] = useState(order.status === 'Menunggu Konfirmasi' || order.status === 'Diproses');
  const [courier, setCourier] = useState(order.courier ?? '');
  const [resi, setResi] = useState(order.resi ?? '');
  const [note, setNote] = useState(order.adminNote ?? '');
  const [ongkir, setOngkir] = useState(String(order.shippingCost ?? 0));
  const next = NEXT[order.status];
  const hasCustom = order.items.some((i) => i.isCustom);

  const waText =
    order.status === 'Menunggu Konfirmasi'
      ? `Halo Kak ${order.buyerName}, terima kasih sudah pesan di ${settings.storeName} (${order.id}).\n\n` +
        order.items.map((i) => `• ${i.name} (${i.variant}) x${i.quantity}`).join('\n') +
        `\n\nStok: READY ✅\nSubtotal: ${formatRupiah(Math.max(0, (order.subtotal ?? 0) - order.discount))}\nOngkir: ${
          order.shippingCost ? formatRupiah(order.shippingCost) : '(diisi)'
        }\n*Total: ${formatRupiah(order.total)}*\n\nPembayaran bisa via transfer / QRIS. Terima kasih!`
      : `Halo Kak ${order.buyerName}, update pesanan *${order.id}* di ${settings.storeName}:\nStatus: *${order.status}*${
          order.resi ? `\nEkspedisi: ${order.courier || 'Kargo'}\nNo. Resi: ${order.resi}` : ''
        }\nTerima kasih!`;

  const advance = async () => {
    if (!next) return;
    if (next.to === 'Diproses') {
      const ok = await confirm({
        title: `Proses ${order.id}?`,
        message: order.items.every((i) => i.isCustom)
          ? 'Tandai pesanan custom ini sudah deal dan mulai dikerjakan.'
          : 'Tandai pesanan ini sudah deal (stok ada & pembeli sudah bayar / setuju COD). Stok produk akan dipotong otomatis.',
        confirmLabel: 'Ya, proses',
      });
      if (!ok) return;
    }
    if (next.to === 'Dikirim' && !order.resi && order.courier !== 'Ambil di Toko') {
      const ok = await confirm({
        title: 'Belum ada nomor resi',
        message: 'Pesanan akan ditandai Dikirim tanpa nomor resi. Lanjutkan?',
        confirmLabel: 'Tetap kirim',
      });
      if (!ok) return;
    }
    store.updateOrderStatus(order.id, next.to, next.to === 'Diproses' ? 'Stok & pembayaran dikonfirmasi admin' : undefined);
  };

  const changeStatus = async (s: OrderStatus) => {
    if (s === 'Dibatalkan') {
      const ok = await confirm({
        title: `Batalkan ${order.id}?`,
        message: order.items.every((i) => i.isCustom)
          ? 'Pesanan custom tidak memakai stok katalog, jadi stok tidak berubah.'
          : order.stockDeducted
          ? 'Stok produk dalam pesanan ini akan dikembalikan otomatis.'
          : 'Pesanan ini belum memotong stok, jadi stok tidak berubah.',
        confirmLabel: 'Batalkan pesanan',
        danger: true,
      });
      if (!ok) return;
    }
    store.updateOrderStatus(order.id, s);
  };

  const saveShipping = () => {
    void store.patchOrder(order.id, { courier: courier.trim(), resi: resi.trim() }, 'Kurir & resi disimpan.');
  };

  const remove = async () => {
    if (
      await confirm({
        title: `Hapus pesanan ${order.id}?`,
        message: 'Data pesanan dihapus permanen dan tidak dihitung di laporan. Stok TIDAK dikembalikan — batalkan dulu jika perlu.',
        confirmLabel: 'Hapus',
        danger: true,
      })
    )
      store.deleteOrder(order.id);
  };

  return (
    <div className="ks-panel">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-3.5 text-left hover:bg-zinc-50 cursor-pointer sm:px-5"
      >
        <span className="font-display text-sm font-extrabold text-[#DC2626]">{order.id}</span>
        <StatusBadge status={order.status} />
        {hasCustom && <span className="rounded-md bg-[#141414] px-1.5 py-0.5 text-[9px] font-bold text-white">CUSTOM</span>}
        <span className="min-w-0 flex-1 truncate text-xs text-zinc-600">
          {order.buyerName} · {order.items.reduce((s, i) => s + i.quantity, 0)} barang
        </span>
        <span className="text-[11px] text-zinc-400">{order.createdAt}</span>
        <span className="font-display text-sm font-extrabold tabular-nums text-[#141414]">{formatRupiah(order.total)}</span>
        <ChevronDown className={`h-4 w-4 text-zinc-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="border-t border-zinc-100 p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            {next && order.status !== 'Dibatalkan' && (
              <button type="button" onClick={advance} className="btn-primary py-2 text-xs">
                {next.label}
              </button>
            )}
            <select
              value={order.status}
              onChange={(e) => changeStatus(e.target.value as OrderStatus)}
              aria-label="Ubah status"
              className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-[#141414] focus:border-[#DC2626] focus:outline-none"
            >
              {ORDER_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <a
              href={waLink(order.buyerPhone, waText)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              {order.status === 'Menunggu Konfirmasi' ? 'Balas: Stok Ready + Total' : 'Kabari Pembeli'}
            </a>
            <button
              type="button"
              onClick={() => printInvoice(order, settings)}
              className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
            >
              <FileText className="h-3.5 w-3.5" /> Invoice
            </button>
            <button
              type="button"
              onClick={() => printShippingLabels([order], settings)}
              className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" /> Label
            </button>
            <button
              type="button"
              aria-label="Hapus pesanan"
              onClick={remove}
              className="ml-auto rounded-lg p-2 text-zinc-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            <div className="space-y-2 md:col-span-7">
              {order.items.map((item, idx) => (
                <div key={idx} className="flex items-start justify-between gap-2 rounded-xl border border-zinc-100 bg-zinc-50 p-3 text-xs">
                  <div>
                    <div className="font-semibold text-[#141414]">
                      {item.isCustom && (
                        <span className="mr-1.5 rounded-md bg-[#DC2626] px-1.5 py-0.5 text-[9px] font-bold text-white">CUSTOM</span>
                      )}
                      {item.name}
                    </div>
                    <div className="mt-0.5 text-[11px] text-zinc-500">
                      {item.variant} · {item.quantity} × {formatRupiah(item.price)}
                    </div>
                    {item.customNotes && <div className="mt-1 text-[10px] font-medium text-[#DC2626]">{item.customNotes}</div>}
                  </div>
                  <span className="shrink-0 font-bold tabular-nums">{formatRupiah(item.price * item.quantity)}</span>
                </div>
              ))}
              <div className="space-y-1 rounded-xl border border-zinc-100 p-3 text-xs text-zinc-600">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>{formatRupiah(order.subtotal ?? order.items.reduce((s, i) => s + i.price * i.quantity, 0))}</span>
                </div>
                <div className="flex justify-between">
                  <span>Ongkir</span>
                  <span>
                    {order.shippingCost
                      ? formatRupiah(order.shippingCost)
                      : order.status === 'Menunggu Konfirmasi'
                        ? 'Belum diisi'
                        : 'GRATIS'}
                  </span>
                </div>
                {order.discount > 0 && (
                  <div className="flex justify-between text-emerald-600">
                    <span>Voucher {order.voucherCode}</span>
                    <span>-{formatRupiah(order.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-zinc-100 pt-1 font-bold text-[#141414]">
                  <span>Total · {order.paymentMethod}</span>
                  <span className="text-[#DC2626]">{formatRupiah(order.total)}</span>
                </div>
              </div>
              <div className="rounded-xl border border-zinc-100 p-3">
                <OrderStatusTimeline order={order} />
              </div>
            </div>

            <div className="space-y-3 md:col-span-5">
              <div className="rounded-xl border border-zinc-100 bg-zinc-50 p-3.5 text-xs">
                <div className="font-bold text-[#141414]">Pembeli</div>
                <div className="mt-1 text-zinc-700">
                  {order.buyerName} · {order.buyerPhone}
                </div>
                <div className="mt-0.5 text-[11px] text-zinc-500">{order.buyerAddress}</div>
                {order.buyerNote && (
                  <div className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">
                    <strong>Catatan:</strong> {order.buyerNote}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-zinc-100 bg-zinc-50 p-3.5 text-xs">
                <div className="mb-2 flex items-center gap-1 font-bold text-zinc-700">
                  <Wallet className="h-3.5 w-3.5 text-[#DC2626]" /> Pembayaran & Ongkir
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={order.paymentMethod}
                    onChange={(e) => void store.patchOrder(order.id, { paymentMethod: e.target.value }, 'Metode bayar disimpan.')}
                    aria-label="Metode pembayaran"
                    className="ks-input py-1.5 text-xs"
                  >
                    {[...new Set([...PAYMENT_OPTIONS, order.paymentMethod])].map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={ongkir}
                    onChange={(e) => setOngkir(e.target.value)}
                    onBlur={() => {
                      const n = Math.max(0, Math.round(Number(ongkir) || 0));
                      if (n !== (order.shippingCost ?? 0)) void store.patchOrder(order.id, { shippingCost: n }, 'Ongkir disimpan, total diperbarui.');
                    }}
                    onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                    placeholder="Ongkir (Rp)"
                    aria-label="Ongkir"
                    className="ks-input py-1.5 text-xs"
                  />
                </div>
                <p className="mt-1.5 text-[10px] text-zinc-400">Isi setelah deal di WhatsApp. Total pesanan dihitung ulang otomatis.</p>
              </div>

              {order.external?.jubelio && (
                <div
                  className={`flex items-center justify-between gap-2 rounded-xl border p-3 text-xs ${
                    order.external.jubelio.error ? 'border-red-200 bg-red-50 text-red-800' : 'border-sky-200 bg-sky-50 text-sky-800'
                  }`}
                >
                  <span>
                    <strong>Jubelio:</strong>{' '}
                    {order.external.jubelio.error ? `gagal — ${order.external.jubelio.error}` : `terkirim (${order.external.jubelio.orderId})`}
                  </span>
                  {order.external.jubelio.error && (
                    <button
                      type="button"
                      onClick={() => void store.jubelioPushOrder(order.id)}
                      className="shrink-0 rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-red-700 hover:bg-red-100 cursor-pointer"
                    >
                      Kirim ulang
                    </button>
                  )}
                </div>
              )}

              <div className="rounded-xl border border-zinc-100 bg-zinc-50 p-3.5 text-xs">
                <div className="mb-2 flex items-center gap-1 font-bold text-zinc-700">
                  <Truck className="h-3.5 w-3.5 text-[#DC2626]" /> Kurir & Nomor Resi
                </div>
                <input
                  list={`couriers-${order.id}`}
                  value={courier}
                  onChange={(e) => setCourier(e.target.value)}
                  placeholder="Pilih / ketik kurir"
                  aria-label="Kurir"
                  className="ks-input mb-1.5 py-1.5 text-xs"
                />
                <datalist id={`couriers-${order.id}`}>
                  {COURIERS.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
                <input
                  value={resi}
                  onChange={(e) => setResi(e.target.value)}
                  placeholder="Nomor resi"
                  aria-label="Nomor resi"
                  className="ks-input py-1.5 font-mono text-xs"
                />
                <button
                  type="button"
                  disabled={courier === (order.courier ?? '') && resi === (order.resi ?? '')}
                  onClick={saveShipping}
                  className="mt-2 w-full rounded-lg bg-[#141414] py-1.5 text-[11px] font-bold text-white hover:bg-[#DC2626] disabled:bg-zinc-200 disabled:text-zinc-400 cursor-pointer"
                >
                  Simpan Resi
                </button>
              </div>

              <div className="rounded-xl border border-zinc-100 bg-zinc-50 p-3.5 text-xs">
                <div className="mb-2 flex items-center gap-1 font-bold text-zinc-700">
                  <StickyNote className="h-3.5 w-3.5 text-[#DC2626]" /> Catatan Internal
                </div>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  onBlur={() => note !== (order.adminNote ?? '') && void store.patchOrder(order.id, { adminNote: note.trim() }, 'Catatan disimpan.')}
                  placeholder="Hanya terlihat admin (mis. progres ukiran)…"
                  aria-label="Catatan internal"
                  className="ks-input resize-none py-1.5 text-xs"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const OrdersTab: React.FC<{ store: Store; customOnly: boolean }> = ({ store, customOnly }) => {
  const { orders, settings } = store;
  const [status, setStatus] = useState<'Semua' | OrderStatus>('Semua');
  const [search, setSearch] = useState('');
  const [manualOpen, setManualOpen] = useState(false);

  const base = useMemo(
    () => (customOnly ? orders.filter((o) => o.items.some((i) => i.isCustom)) : orders),
    [orders, customOnly]
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return base.filter((o) => {
      if (status !== 'Semua' && o.status !== status) return false;
      if (!q) return true;
      return `${o.id} ${o.buyerName} ${o.buyerPhone} ${o.resi ?? ''} ${o.items.map((i) => i.name).join(' ')}`.toLowerCase().includes(q);
    });
  }, [base, status, search]);

  const exportCsv = () =>
    downloadCsv(customOnly ? 'pesanan-custom.csv' : 'pesanan.csv', [
      ['ID', 'Tanggal', 'Pembeli', 'No HP', 'Alamat', 'Produk', 'Subtotal', 'Ongkir', 'Diskon', 'Total', 'Pembayaran', 'Status', 'Kurir', 'Resi'],
      ...visible.map((o) => [
        o.id,
        o.createdAt,
        o.buyerName,
        o.buyerPhone,
        o.buyerAddress,
        o.items.map((i) => `${i.quantity}x ${i.name} (${i.variant})`).join('; '),
        o.subtotal ?? '',
        o.shippingCost ?? 0,
        o.discount,
        o.total,
        o.paymentMethod,
        o.status,
        o.courier ?? '',
        o.resi ?? '',
      ]),
    ]);

  const toPack = visible.filter((o) => o.status === 'Diproses');

  return (
    <div className="space-y-3">
      <div className="ks-panel space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex min-w-[200px] flex-1 items-center rounded-xl border border-zinc-200 bg-white px-3 focus-within:border-[#DC2626]">
            <Search className="mr-2 h-4 w-4 shrink-0 text-zinc-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari ID, nama, no. HP, resi, produk…"
              aria-label="Cari pesanan"
              className="w-full bg-transparent py-2 text-xs focus:outline-none"
            />
          </div>
          {toPack.length > 0 && (
            <button
              type="button"
              onClick={() => printShippingLabels(toPack, settings)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" /> Cetak {toPack.length} Label
            </button>
          )}
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </button>
          {customOnly && (
            <button
              type="button"
              onClick={() => setManualOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC2626] px-3 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#B91C1C] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Catat Pesanan Custom
            </button>
          )}
        </div>
        {customOnly && (
          <p className="text-[11px] text-zinc-500">
            Pesanan custom masuk lewat WhatsApp. Setelah deal, catat di sini supaya progresnya terpantau sampai selesai.
          </p>
        )}
        <div className="flex gap-1.5 overflow-x-auto text-xs">
          {(['Semua', ...ORDER_STATUSES] as const).map((st) => {
            const n = st === 'Semua' ? base.length : base.filter((o) => o.status === st).length;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatus(st)}
                className={`shrink-0 rounded-full px-3 py-1.5 font-semibold cursor-pointer ${
                  status === st ? 'bg-[#DC2626] text-white' : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
                }`}
              >
                {st} ({n})
              </button>
            );
          })}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="ks-panel p-12 text-center text-xs text-zinc-500">
          {customOnly ? (
            <>
              Belum ada pesanan custom pada filter ini.
              <br />
              <button type="button" onClick={() => setManualOpen(true)} className="mt-2 font-semibold text-[#DC2626] hover:underline cursor-pointer">
                + Catat pesanan custom dari WhatsApp
              </button>
            </>
          ) : (
            'Belum ada pesanan pada filter ini.'
          )}
        </div>
      ) : (
        visible.map((o) => <OrderCard key={o.id} order={o} store={store} />)
      )}
      {manualOpen && <ManualOrderModal store={store} onClose={() => setManualOpen(false)} />}
    </div>
  );
};
