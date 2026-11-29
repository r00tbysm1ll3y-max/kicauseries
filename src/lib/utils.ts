import type { Voucher } from '../types/shop';

/** "0896-0174-4449" -> "6289601744449" */
export const toWaNumber = (phone: string): string => {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('0')) return '62' + digits.slice(1);
  if (digits.startsWith('8')) return '62' + digits;
  return digits;
};

export const waLink = (phone: string, text?: string): string =>
  `https://wa.me/${toWaNumber(phone)}${text ? `?text=${encodeURIComponent(text)}` : ''}`;

export const nowLabel = (date: Date = new Date()): string =>
  date.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });

export const normalizePhone = (phone: string): string => phone.replace(/\D/g, '').replace(/^62/, '0');

export const soldLabelFor = (count: number): string => {
  if (count <= 0) return 'Baru rilis';
  if (count >= 1000) {
    const k = Math.floor(count / 100) / 10;
    return `${k.toLocaleString('id-ID')}rb+ terjual`;
  }
  return `${count} terjual`;
};

export const todayISO = (): string => {
  const d = new Date();
  const tz = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - tz).toISOString().slice(0, 10);
};

export type VoucherCheck =
  | { ok: true; discount: number }
  | { ok: false; reason: string };

/** Validasi voucher & hitung potongan. */
export const evaluateVoucher = (v: Voucher, subtotal: number): VoucherCheck => {
  if (v.isActive === false) return { ok: false, reason: 'Voucher sedang tidak aktif' };
  if (v.expiresAt && v.expiresAt < todayISO()) return { ok: false, reason: 'Voucher sudah kedaluwarsa' };
  if (v.quota && v.quota > 0 && (v.usedCount ?? 0) >= v.quota)
    return { ok: false, reason: 'Kuota voucher sudah habis' };
  if (subtotal < v.minSpend) return { ok: false, reason: 'Belum mencapai minimal belanja' };
  let discount =
    v.discountType === 'percent' ? Math.round((subtotal * v.value) / 100) : v.value;
  if (v.discountType === 'percent' && v.maxDiscount && v.maxDiscount > 0) {
    discount = Math.min(discount, v.maxDiscount);
  }
  return { ok: true, discount: Math.min(discount, subtotal) };
};

export const isVoucherUsable = (v: Voucher): boolean => {
  if (v.isActive === false) return false;
  if (v.expiresAt && v.expiresAt < todayISO()) return false;
  if (v.quota && v.quota > 0 && (v.usedCount ?? 0) >= v.quota) return false;
  return true;
};

const rp = (n: number) => 'Rp' + Math.round(n).toLocaleString('id-ID');

export interface OrderMessageInput {
  storeName: string;
  orderId?: string;
  items: { name: string; variant: string; quantity: number; price: number; customNotes?: string; sku?: string }[];
  subtotal: number;
  discount: number;
  voucherCode?: string;
  buyerName: string;
  buyerPhone: string;
  buyerAddress: string;
  buyerNote?: string;
}

/** Pesan WhatsApp pesanan dari pembeli ke admin. */
export const buildOrderWaText = (o: OrderMessageInput): string =>
  [
    `Halo ${o.storeName}, saya mau pesan:`,
    o.orderId ? `*No. Pesanan: ${o.orderId}*` : '',
    '',
    ...o.items.map(
      (i, n) =>
        `${n + 1}. ${i.name}\n   Varian: ${i.variant}${i.sku ? ` (SKU ${i.sku})` : ''}\n   ${i.quantity} x ${rp(i.price)} = ${rp(i.price * i.quantity)}${
          i.customNotes ? `\n   ${i.customNotes}` : ''
        }`
    ),
    '',
    `Subtotal: ${rp(o.subtotal)}`,
    o.discount > 0 ? `Voucher ${o.voucherCode ?? ''}: -${rp(o.discount)}` : '',
    `*Estimasi total: ${rp(Math.max(0, o.subtotal - o.discount))}* (belum termasuk ongkir)`,
    '',
    `Nama: ${o.buyerName}`,
    `No. WA: ${o.buyerPhone}`,
    `Alamat: ${o.buyerAddress}`,
    o.buyerNote ? `Catatan: ${o.buyerNote}` : '',
    '',
    'Mohon info ketersediaan stok, ongkir, dan cara pembayarannya. Terima kasih.',
  ]
    .filter((line, idx, arr) => line !== '' || (arr[idx - 1] !== '' && idx > 0))
    .join('\n');

export const genId =(prefix: string): string =>
  `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const escapeHtml = (s: string): string =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
