import type { Product, StoreOrder, StoreSettings, Voucher } from '../types/shop';
// Ekstensi .ts wajib: file ini juga dijalankan langsung oleh Node di server
import { TOKOPEDIA_PRODUCTS } from './products.tokopedia.ts';

export const formatRupiah = (amount: number): string => {
  return 'Rp' + Math.round(amount).toLocaleString('id-ID');
};

export const DEFAULT_SETTINGS: StoreSettings = {
  storeName: 'Kicau Series Store',
  tagline: 'Sangkar Burung, Kerodong & Jersey Kicau Mania · Tulungagung',
  whatsapp: '0896-0174-4449',
  address: 'Kab. Tulungagung, Jawa Timur',
  announcement: 'Semua sangkar dikirim dengan packing kayu • Pesan & konsultasi langsung via WhatsApp',
  showAnnouncement: true,
  instagram: 'https://instagram.com/kicauseriestulungagung',
  tiktok: 'https://tiktok.com/@kicauseriesstore',
  facebook: 'https://www.facebook.com/share/1CYVQoDeh1/?mibextid=wwXIfr',
  tokopedia: 'https://www.tokopedia.com/kicau-series-store',
  linktree: 'https://linktr.ee/KicauSeries',
  lowStockThreshold: 5,
};

/** Toko asli dimulai tanpa pesanan contoh */
export const INITIAL_ORDERS: StoreOrder[] = [];

export const CATEGORIES: {
  id: Product['category'] | 'Semua';
  label: string;
  subtitle: string;
  iconBg: string;
}[] = [
  { id: 'Semua', label: 'Semua Produk', subtitle: 'Katalog Lengkap', iconBg: 'bg-[#FEF2F2] text-[#DC2626]' },
  { id: 'Helopet & Pleci', label: 'Helopet & Pleci', subtitle: 'Sogon / Konin', iconBg: 'bg-emerald-50 text-emerald-700' },
  { id: 'Lovebird', label: 'Sangkar Kapsul', subtitle: 'Lovebird & Parkit', iconBg: 'bg-rose-50 text-rose-600' },
  { id: 'Murai Batu', label: 'Sangkar Murai', subtitle: 'Ø 55–60 cm', iconBg: 'bg-amber-50 text-amber-700' },
  { id: 'Kotak / Kacer', label: 'Sangkar Kotak', subtitle: 'Kacer & Cucak Ijo', iconBg: 'bg-orange-50 text-orange-700' },
  { id: 'Kerodong Printing', label: 'Kerodong', subtitle: 'Printing & Katun', iconBg: 'bg-indigo-50 text-indigo-700' },
  { id: 'Jersey & Kaos', label: 'Jersey & Kaos', subtitle: 'Kicau Mania', iconBg: 'bg-violet-50 text-violet-700' },
  { id: 'Aksesoris & Merch', label: 'Aksesoris', subtitle: 'Tangkringan, Cepuk, Merch', iconBg: 'bg-sky-50 text-sky-700' },
];

/** Belum ada promo. Voucher bisa dibuat kapan saja dari Seller Centre → Voucher. */
export const VOUCHERS: Voucher[] = [];

/** Katalog asli dari Tokopedia Kicau Series Store (lihat products.tokopedia.ts) */
export const PRODUCTS: Product[] = TOKOPEDIA_PRODUCTS;
