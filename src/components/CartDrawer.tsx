import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Trash2,
  Minus,
  Plus,
  TicketPercent,
  CheckCircle2,
  ArrowLeft,
  ShieldCheck,
  ShoppingBag,
  Tag,
  MessageCircle,
  AlertTriangle,
  Info,
} from 'lucide-react';
import type { CheckoutPayload } from '../types/shop';
import { formatRupiah } from '../data/catalog';
import { buildOrderWaText, evaluateVoucher, isVoucherUsable, waLink } from '../lib/utils';
import type { Store } from '../store/useStore';
import { ApiError } from '../lib/api';
import { ProductImage } from './ProductImage';
import { variantPrice, variantSku, variantStock } from '../lib/product';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  store: Store;
}

type Step = 'cart' | 'checkout' | 'sent';

export const CartDrawer: React.FC<CartDrawerProps> = ({ isOpen, onClose, store }) => {
  const { cart, setCart, products, vouchers, settings, buyer } = store;

  const [step, setStep] = useState<Step>('cart');
  const [voucherCode, setVoucherCode] = useState<string | null>(null);
  const [codeInput, setCodeInput] = useState('');
  const [codeError, setCodeError] = useState('');
  const [name, setName] = useState(buyer.name);
  const [phone, setPhone] = useState(buyer.phone);
  const [address, setAddress] = useState(buyer.address);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sendError, setSendError] = useState('');
  const [sentLink, setSentLink] = useState('');
  const [sentId, setSentId] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && handleClose();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Harga mengikuti data produk terbaru; stok hanya informasi (dikonfirmasi admin via WA)
  const liveItems = useMemo(
    () =>
      cart.map((item) => {
        if (item.isCustom) return { item, price: item.price, available: true, listedStock: Infinity, sku: undefined as string | undefined };
        const prod = products.find((p) => p.id === item.productId);
        return {
          item,
          price: prod ? variantPrice(prod, item.variant) : item.price,
          available: Boolean(prod && !prod.isHidden),
          listedStock: prod ? variantStock(prod, item.variant) : 0,
          sku: prod ? variantSku(prod, item.variant) : item.sku,
        };
      }),
    [cart, products]
  );

  const selected = liveItems.filter((l) => l.item.selected);
  const unavailable = selected.filter((l) => !l.available);
  const subtotal = selected.reduce((s, l) => s + l.price * l.item.quantity, 0);

  const usableVouchers = vouchers.filter(isVoucherUsable);
  const voucher = voucherCode ? vouchers.find((v) => v.code === voucherCode) : undefined;
  const voucherResult = voucher ? evaluateVoucher(voucher, subtotal) : null;
  const discount = voucherResult?.ok ? voucherResult.discount : 0;
  const estimate = Math.max(0, subtotal - discount);
  const allSelected = cart.length > 0 && cart.every((i) => i.selected);

  if (!isOpen) return null;

  function handleClose() {
    if (step === 'sent') setStep('cart');
    onClose();
  }

  const applyCode = (e: React.FormEvent) => {
    e.preventDefault();
    const code = codeInput.trim().toUpperCase();
    const v = vouchers.find((x) => x.code === code);
    if (!v) return setCodeError('Kode voucher tidak ditemukan.');
    const res = evaluateVoucher(v, subtotal);
    if (!res.ok) return setCodeError(res.reason);
    setVoucherCode(code);
    setCodeError('');
    setCodeInput('');
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (unavailable.length > 0 || selected.length === 0 || submitting) return;
    setSubmitting(true);

    // Buka tab WhatsApp lebih dulu (sinkron dengan klik) agar tidak diblokir browser
    const waWindow = window.open('', '_blank');

    const msgBase = {
      storeName: settings.storeName,
      items: selected.map((l) => ({
        name: l.item.name,
        variant: l.item.variant,
        quantity: l.item.quantity,
        price: l.price,
        sku: l.sku,
        customNotes: l.item.customNotes,
      })),
      subtotal,
      discount,
      voucherCode: discount > 0 ? (voucherCode ?? undefined) : undefined,
      buyerName: name.trim(),
      buyerPhone: phone.trim(),
      buyerAddress: address.trim(),
      buyerNote: note.trim() || undefined,
    };

    const payload: CheckoutPayload = {
      buyerName: msgBase.buyerName,
      buyerPhone: msgBase.buyerPhone,
      buyerAddress: msgBase.buyerAddress,
      buyerNote: msgBase.buyerNote,
      voucherCode: msgBase.voucherCode,
      items: selected.map((l) =>
        l.item.isCustom
          ? {
              variant: l.item.variant,
              quantity: l.item.quantity,
              custom: { name: l.item.name, price: l.item.price, customNotes: l.item.customNotes },
            }
          : { productId: l.item.productId, variant: l.item.variant, quantity: l.item.quantity }
      ),
    };

    let orderId = '';
    try {
      // Catat pesanan di Seller Centre
      const order = await store.placeOrder(
        payload,
        selected.map((l) => l.item.id),
        { name: msgBase.buyerName, phone: msgBase.buyerPhone, address: msgBase.buyerAddress }
      );
      orderId = order.id;
    } catch (err) {
      // Data pesanan ditolak server (mis. nomor WA tidak valid, produk habis dijual) → beri tahu pembeli, keranjang tetap
      if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
        waWindow?.close();
        setSendError(err.message);
        setSubmitting(false);
        return;
      }
      // Server/jaringan bermasalah → pesanan tetap dikirim lewat WhatsApp agar tidak hilang
      const ids = new Set(selected.map((l) => l.item.id));
      setCart((prev) => prev.filter((i) => !ids.has(i.id)));
    }
    setSendError('');

    const link = waLink(settings.whatsapp, buildOrderWaText({ ...msgBase, orderId: orderId || undefined }));
    if (waWindow) waWindow.location.href = link;
    else window.location.href = link;

    setSentLink(link);
    setSentId(orderId);
    setVoucherCode(null);
    setNote('');
    setSubmitting(false);
    setStep('sent');
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm" onClick={handleClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Keranjang belanja"
        className="flex h-full w-full max-w-[440px] flex-col bg-[#F5F5F5] shadow-2xl slide-in-right"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center gap-2 border-b border-gray-200 bg-white px-4 py-4 shadow-sm">
          {step === 'checkout' && (
            <button
              type="button"
              aria-label="Kembali"
              onClick={() => setStep('cart')}
              className="rounded-full p-1.5 text-gray-500 hover:bg-gray-100 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
          <h2 className="flex-1 font-display text-base font-bold text-[#1A1A1A]">
            {step === 'cart' ? `Keranjang Saya (${cart.length})` : step === 'checkout' ? 'Data Pemesan' : 'Pesanan Terkirim'}
          </h2>
          <button
            type="button"
            aria-label="Tutup"
            onClick={handleClose}
            className="rounded-full p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
          {step === 'sent' ? (
            <div className="space-y-3 fade-up">
              <div className="flex flex-col items-center rounded-2xl border border-gray-100 bg-white p-6 text-center shadow-sm">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                  <CheckCircle2 className="h-9 w-9" />
                </div>
                <h3 className="mt-4 font-display text-xl font-extrabold text-[#1A1A1A]">Tinggal kirim chat-nya!</h3>
                {sentId && (
                  <p className="mt-1 text-sm text-gray-500">
                    No. Pesanan: <strong className="text-[#DC2626]">{sentId}</strong>
                  </p>
                )}
                <p className="mt-3 text-xs leading-relaxed text-gray-600">
                  WhatsApp sudah terbuka dengan detail pesananmu. Tekan <strong>Kirim</strong> di WhatsApp, lalu admin akan
                  membalas dengan info <strong>ketersediaan stok, ongkir, dan cara pembayaran</strong>.
                </p>
              </div>

              <a
                href={sentLink}
                target="_blank"
                rel="noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white shadow hover:bg-emerald-700"
              >
                <MessageCircle className="h-4 w-4" />
                WhatsApp belum terbuka? Klik di sini
              </a>

              <div className="flex items-start gap-2 rounded-2xl border border-gray-100 bg-white p-4 text-xs text-gray-600">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                Jangan transfer sebelum admin mengonfirmasi stok & total akhir. Semua sangkar dikirim dengan packing kayu.
              </div>

              <button type="button" onClick={handleClose} className="btn-primary w-full rounded-xl py-2.5 text-xs">
                Lanjut Belanja
              </button>
            </div>
          ) : step === 'checkout' ? (
            <form id="checkout-form" onSubmit={handleSend} className="space-y-3">
              <div className="flex items-start gap-2 rounded-2xl border border-sky-100 bg-sky-50 p-3.5 text-xs text-sky-900">
                <Info className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Pesanan dikirim ke WhatsApp admin. Stok, ongkir & cara bayar dikonfirmasi admin di chat — <strong>belum ada
                  pembayaran di web</strong>.
                </span>
              </div>

              <div className="space-y-3 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
                <div>
                  <label htmlFor="co-name" className="text-xs font-semibold text-gray-600">Nama</label>
                  <input
                    id="co-name"
                    required
                    autoComplete="name"
                    maxLength={80}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Nama lengkap"
                    className="ks-input mt-1.5"
                  />
                </div>
                <div>
                  <label htmlFor="co-phone" className="text-xs font-semibold text-gray-600">No. WhatsApp</label>
                  <input
                    id="co-phone"
                    required
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    pattern="[+]?[0-9][0-9\-\s]{8,18}"
                    maxLength={20}
                    title="Masukkan nomor WhatsApp yang valid, contoh 0812-3456-7890"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="08xx-xxxx-xxxx"
                    className="ks-input mt-1.5"
                  />
                </div>
                <div>
                  <label htmlFor="co-address" className="text-xs font-semibold text-gray-600">Alamat Pengiriman</label>
                  <textarea
                    id="co-address"
                    required
                    rows={3}
                    autoComplete="street-address"
                    maxLength={400}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Jalan, kelurahan, kecamatan, kota/kabupaten — untuk hitung ongkir"
                    className="ks-input mt-1.5 resize-none"
                  />
                </div>
                <div>
                  <label htmlFor="co-note" className="text-xs font-semibold text-gray-600">Catatan (opsional)</label>
                  <input
                    id="co-note"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Mis. warna cadangan, mau ambil di toko…"
                    maxLength={200}
                    className="ks-input mt-1.5"
                  />
                </div>
              </div>

              <div className="space-y-1.5 rounded-2xl border border-gray-100 bg-white p-4 text-xs shadow-sm">
                <h3 className="mb-1 text-[11px] font-bold uppercase tracking-widest text-gray-400">Ringkasan</h3>
                {selected.map((l) => (
                  <div key={l.item.id} className="flex justify-between gap-3 text-gray-600">
                    <span className="line-clamp-1">
                      {l.item.quantity}× {l.item.name}
                    </span>
                    <span className="shrink-0">{formatRupiah(l.price * l.item.quantity)}</span>
                  </div>
                ))}
                {discount > 0 && (
                  <div className="flex justify-between text-emerald-600">
                    <span>Voucher {voucherCode}</span>
                    <span>-{formatRupiah(discount)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-gray-100 pt-1.5 text-gray-500">
                  <span>Ongkir</span>
                  <span>Dikonfirmasi admin</span>
                </div>
              </div>
            </form>
          ) : cart.length === 0 ? (
            <div className="flex h-72 flex-col items-center justify-center rounded-2xl border border-gray-100 bg-white p-6 text-center">
              <ShoppingBag className="h-14 w-14 text-gray-200" />
              <p className="mt-4 text-sm font-bold text-gray-600">Keranjang masih kosong</p>
              <p className="mt-1 text-xs text-gray-400">Yuk pilih sangkar favorit atau buat desain custom!</p>
              <button type="button" onClick={handleClose} className="btn-primary mt-4">
                Mulai Belanja
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between rounded-xl border border-gray-100 bg-white px-4 py-3 text-xs shadow-sm">
                <label className="flex cursor-pointer items-center gap-2.5 font-bold text-[#1A1A1A]">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={() => setCart((prev) => prev.map((i) => ({ ...i, selected: !allSelected })))}
                    className="h-4 w-4 rounded accent-[#DC2626]"
                  />
                  Pilih Semua ({cart.length})
                </label>
                <button
                  type="button"
                  onClick={() => setCart((prev) => prev.filter((i) => !i.selected))}
                  disabled={selected.length === 0}
                  className="text-[11px] font-semibold text-gray-500 hover:text-red-600 disabled:opacity-40 cursor-pointer"
                >
                  Hapus terpilih
                </button>
              </div>

              {liveItems.map(({ item, price, available, listedStock }) => (
                <div
                  key={item.id}
                  className={`flex gap-3 rounded-2xl border bg-white p-3.5 shadow-sm ${available ? 'border-gray-100' : 'border-red-100 opacity-70'}`}
                >
                  <input
                    type="checkbox"
                    aria-label={`Pilih ${item.name}`}
                    checked={item.selected}
                    onChange={() => setCart((prev) => prev.map((i) => (i.id === item.id ? { ...i, selected: !i.selected } : i)))}
                    className="mt-6 h-4 w-4 shrink-0 cursor-pointer accent-[#DC2626]"
                  />
                  <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-gray-100 bg-[#FAFAFA]">
                    <ProductImage
                      imageUrl={item.imageUrl ?? products.find((p) => p.id === item.productId)?.imageUrl}
                      visual={item.visual}
                      alt={item.name}
                      fallbackSize="sm"
                    />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="line-clamp-2 text-xs font-semibold leading-snug text-[#1A1A1A]">{item.name}</h4>
                        <button
                          type="button"
                          onClick={() => setCart((prev) => prev.filter((i) => i.id !== item.id))}
                          aria-label="Hapus"
                          className="mt-0.5 shrink-0 text-gray-300 hover:text-red-500 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {item.isCustom && (
                          <span className="rounded-lg bg-[#DC2626] px-2 py-0.5 text-[9px] font-bold uppercase text-white">Custom</span>
                        )}
                        <span className="truncate text-[11px] text-gray-500">{item.variant}</span>
                      </div>
                      {item.customNotes && <p className="mt-1 text-[10px] leading-tight text-gray-400">{item.customNotes}</p>}
                      {!available && (
                        <p className="mt-1 flex items-center gap-1 text-[10px] font-bold text-red-600">
                          <AlertTriangle className="h-3 w-3" /> Produk sudah tidak dijual
                        </p>
                      )}
                      {available && !item.isCustom && item.quantity > listedStock && (
                        <p className="mt-1 flex items-center gap-1 text-[10px] font-semibold text-amber-700">
                          <Info className="h-3 w-3" /> Stok perlu dicek admin
                        </p>
                      )}
                    </div>

                    <div className="mt-2.5 flex items-center justify-between">
                      <span className="text-sm font-extrabold text-[#DC2626]">{formatRupiah(price)}</span>
                      <div className="inline-flex items-center overflow-hidden rounded-xl border-2 border-gray-200">
                        <button
                          type="button"
                          aria-label="Kurangi"
                          onClick={() => store.updateCartQty(item.id, -1)}
                          className="px-2.5 py-1.5 text-gray-500 hover:bg-gray-100 cursor-pointer"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-7 text-center text-xs font-bold text-[#1A1A1A]">{item.quantity}</span>
                        <button
                          type="button"
                          aria-label="Tambah"
                          onClick={() => store.updateCartQty(item.id, 1)}
                          className="px-2.5 py-1.5 text-gray-500 hover:bg-gray-100 cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}

              {/* Voucher */}
              {usableVouchers.length > 0 && (
                <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
                  <div className="mb-3 flex items-center gap-2 text-xs font-bold text-[#1A1A1A]">
                    <Tag className="h-4 w-4 text-[#DC2626]" />
                    Voucher Toko
                  </div>
                  <form onSubmit={applyCode} className="mb-2.5 flex gap-2">
                    <input
                      value={codeInput}
                      onChange={(e) => {
                        setCodeInput(e.target.value);
                        setCodeError('');
                      }}
                      placeholder="Masukkan kode voucher"
                      aria-label="Kode voucher"
                      className="ks-input py-2 text-xs uppercase"
                    />
                    <button type="submit" disabled={!codeInput.trim()} className="btn-primary shrink-0 px-4 py-2 text-xs disabled:opacity-50">
                      Pakai
                    </button>
                  </form>
                  {codeError && <p className="mb-2 text-[11px] font-semibold text-red-600">{codeError}</p>}
                  <div className="space-y-2">
                    {usableVouchers.map((v) => {
                      const res = evaluateVoucher(v, subtotal);
                      const active = voucherCode === v.code;
                      return (
                        <button
                          key={v.code}
                          type="button"
                          disabled={!res.ok && !active}
                          onClick={() => setVoucherCode(active ? null : v.code)}
                          className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left text-xs transition-all ${
                            !res.ok && !active
                              ? 'cursor-not-allowed border-gray-100 bg-gray-50 opacity-50'
                              : active
                                ? 'cursor-pointer border-[#DC2626] bg-[#FEF2F2] ring-1 ring-[#DC2626]/20'
                                : 'cursor-pointer border-gray-200 hover:border-orange-300'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#DC2626]/10">
                              <TicketPercent className="h-4 w-4 text-[#DC2626]" />
                            </div>
                            <div>
                              <div className="font-bold text-[#DC2626]">{v.code}</div>
                              <div className="mt-0.5 text-[10px] text-gray-500">{v.title}</div>
                            </div>
                          </div>
                          <span
                            className={`shrink-0 rounded-lg px-2 py-1 text-[10px] font-bold ${
                              active ? 'bg-[#DC2626] text-white' : 'bg-gray-100 text-gray-700'
                            }`}
                          >
                            {active ? 'Dipakai ✓' : res.ok ? 'Pakai' : `Min. ${formatRupiah(v.minSpend)}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        {step !== 'sent' && cart.length > 0 && (
          <div className="border-t border-gray-200 bg-white px-4 py-4 shadow-[0_-2px_12px_rgba(0,0,0,0.06)]">
            {discount > 0 && (
              <div className="mb-1 flex items-center justify-between text-xs text-emerald-600">
                <span>Hemat voucher ({voucherCode})</span>
                <span className="font-bold">-{formatRupiah(discount)}</span>
              </div>
            )}
            {unavailable.length > 0 && (
              <p className="mb-2 text-[11px] font-semibold text-red-600">
                Ada {unavailable.length} produk yang sudah tidak dijual. Hapus dulu dari keranjang.
              </p>
            )}
            {step === 'checkout' && sendError && (
              <p role="alert" className="mb-2 text-[11px] font-semibold text-red-600">
                {sendError}
              </p>
            )}
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] text-gray-500">
                  Estimasi ({selected.reduce((s, l) => s + l.item.quantity, 0)} barang, belum ongkir)
                </div>
                <div className="font-display text-xl font-extrabold text-[#DC2626]">{formatRupiah(estimate)}</div>
              </div>

              {step === 'cart' ? (
                <button
                  type="button"
                  disabled={selected.length === 0 || unavailable.length > 0}
                  onClick={() => setStep('checkout')}
                  className="rounded-xl bg-[#DC2626] px-6 py-3 text-sm font-bold text-white shadow hover:bg-[#B91C1C] disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-400 cursor-pointer"
                >
                  Pesan ({selected.length})
                </button>
              ) : (
                <button
                  type="submit"
                  form="checkout-form"
                  disabled={unavailable.length > 0 || selected.length === 0 || submitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-gray-200 cursor-pointer"
                >
                  <MessageCircle className="h-4 w-4" />
                  {submitting ? 'Membuka WA…' : 'Kirim via WhatsApp'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
