export type CageShape = 'murai' | 'kotak' | 'kapsul' | 'mahkota';

export type CageCategory =
  | 'Semua'
  | 'Helopet & Pleci'
  | 'Murai Batu'
  | 'Kotak / Kacer'
  | 'Lovebird'
  | 'Kerodong Printing'
  | 'Jersey & Kaos'
  | 'Aksesoris & Merch';

export type TebokMotif = 'polos' | 'ukir-naga' | 'batik-parang' | 'decal-racing';

export interface CageVisualConfig {
  shape: CageShape;
  frameColor: string;
  barColor: string;
  tebokColor: string;
  accentColor: string;
  motif: TebokMotif;
  customText?: string;
  hasPionCrown?: boolean;
}

export interface ProductReview {
  id: string;
  author: string;
  rating: number;
  variant: string;
  comment: string;
  date: string;
  /** Balasan penjual (diisi dari Seller Centre) */
  sellerReply?: string;
}

export interface Product {
  id: string;
  name: string;
  category: Exclude<CageCategory, 'Semua'>;
  price: number;
  originalPrice?: number;
  discountPercent?: number;
  stock: number;
  rating: number;
  soldCount: number;
  soldLabel: string;
  location: string;
  badge?: 'Mall' | 'Star+' | 'Lomba' | 'Terlaris';
  isFlashSale?: boolean;
  flashStockPercent?: number;
  /** Produk diarsipkan: tidak tampil di toko, tetap ada di Seller Centre */
  isHidden?: boolean;
  /** Berat kirim dalam gram (untuk info ekspedisi) */
  weightGram?: number;
  /** Foto produk (mis. /products/123.jpg). Kosong → pakai ilustrasi sangkar */
  imageUrl?: string;
  /** Foto tambahan (maks. 8), tampil sebagai galeri di halaman produk */
  images?: string[];
  /** Video produk (disimpan di penyimpanan web sendiri) */
  videoUrl?: string;
  /** Link produk yang sama di Tokopedia */
  tokopediaUrl?: string;
  isPreorder?: boolean;
  material: string;
  /** Nama-nama varian (selalu diisi; ['Standar'] bila tanpa varian). Detail per varian ada di variantOptions */
  variants: string[];
  /** Detail per varian: SKU, harga & stok sendiri (dipakai untuk sinkron Jubelio/marketplace) */
  variantOptions?: ProductVariant[];
  description: string;
  specs: { label: string; value: string }[];
  visual: CageVisualConfig;
  reviews: ProductReview[];

  /* ── Identitas untuk sinkronisasi (Jubelio / marketplace) ── */
  /** SKU / kode barang induk */
  sku?: string;
  barcode?: string;
  brand?: string;
  /** Asal data: dibuat manual di Seller Centre, salinan Tokopedia, atau dikelola Jubelio */
  source?: ProductSource;
  /** ID produk di sistem luar, mis. { jubelio: '12345' } */
  externalIds?: { jubelio?: string };
  /** Terakhir disinkronkan dari sistem luar (ISO) */
  syncedAt?: string;
}

export type ProductSource = 'manual' | 'tokopedia' | 'jubelio';

export interface ProductVariant {
  /** Nama varian yang tampil ke pembeli, mis. "Merah - No. 2" */
  name: string;
  sku?: string;
  barcode?: string;
  /** Kosong = pakai harga produk */
  price?: number;
  /** Kosong = pakai stok produk */
  stock?: number;
  /** ID varian di sistem luar (mis. item_id Jubelio) */
  externalId?: string;
}

/**
 * Alur pesanan via WhatsApp:
 * Menunggu Konfirmasi (pembeli baru chat) → Diproses (deal & dibayar, stok dipotong) → Dikirim → Selesai
 */
export type OrderStatus = 'Menunggu Konfirmasi' | 'Diproses' | 'Dikirim' | 'Selesai' | 'Dibatalkan';

export const ORDER_STATUSES: OrderStatus[] = ['Menunggu Konfirmasi', 'Diproses', 'Dikirim', 'Selesai', 'Dibatalkan'];

/** Status yang dianggap transaksi jadi (stok terpotong & dihitung omzet) */
export const COMMITTED_STATUSES: OrderStatus[] = ['Diproses', 'Dikirim', 'Selesai'];

export const PAYMENT_OPTIONS = ['Belum ditentukan', 'Transfer Bank', 'QRIS / E-Wallet', 'COD', 'Tunai di Toko'] as const;

export interface OrderHistoryEntry {
  status: OrderStatus;
  at: string;
  note?: string;
}

export interface OrderItem {
  productId?: string;
  name: string;
  variant: string;
  /** SKU varian/produk saat dipesan (untuk dikirim ke Jubelio) */
  sku?: string;
  quantity: number;
  price: number;
  isCustom?: boolean;
  customNotes?: string;
  /** Jumlah stok yang benar-benar dipotong saat pesanan diproses (dikembalikan persis saat dibatalkan) */
  stockTaken?: number;
}

export interface StoreOrder {
  id: string;
  createdAt: string;
  /** Timestamp (ms) untuk analitik & pengurutan */
  createdAtTs?: number;
  buyerName: string;
  buyerPhone: string;
  buyerAddress: string;
  buyerNote?: string;
  paymentMethod: string;
  subtotal?: number;
  shippingCost?: number;
  voucherCode?: string;
  total: number;
  discount: number;
  status: OrderStatus;
  courier?: string;
  resi?: string;
  /** Catatan internal admin (tidak terlihat pembeli) */
  adminNote?: string;
  /** Stok produk sudah dipotong untuk pesanan ini */
  stockDeducted?: boolean;
  /** Status pengiriman pesanan ke sistem luar (Jubelio) */
  external?: { jubelio?: { orderId?: string; syncedAt?: string; error?: string } };
  history?: OrderHistoryEntry[];
  items: OrderItem[];
}

export interface CustomDesignState {
  shape: CageShape;
  customShapeName?: string;
  size: 'No. 1 (Ø 60cm)' | 'No. 2 (Ø 55cm)' | 'No. 3 (Ø 50cm)' | 'Mini (Ø 30cm)';
  material: 'Kayu Jati Tua' | 'Bambu Pilihan' | 'Fiber Karbon' | 'Jati + Kuningan';
  finish: {
    id: string;
    name: string;
    frameColor: string;
    tebokColor: string;
    barColor: string;
    accentColor: string;
    extraPrice: number;
  };
  motif: TebokMotif;
  customMotifName?: string;
  customText: string;
  accessories: string[];
}

export interface CartItem {
  id: string;
  productId?: string;
  name: string;
  variant: string;
  sku?: string;
  price: number;
  originalPrice?: number;
  quantity: number;
  selected: boolean;
  isCustom?: boolean;
  customNotes?: string;
  visual: CageVisualConfig;
  imageUrl?: string;
}

export interface Voucher {
  code: string;
  title: string;
  description: string;
  discountType: 'percent' | 'flat';
  value: number;
  minSpend: number;
  isActive?: boolean;
  /** Maks. potongan untuk voucher persen (0 / kosong = tanpa batas) */
  maxDiscount?: number;
  /** Kuota pemakaian (0 / kosong = tanpa batas) */
  quota?: number;
  usedCount?: number;
  /** Tanggal kedaluwarsa format YYYY-MM-DD */
  expiresAt?: string;
}

export interface StoreSettings {
  storeName: string;
  tagline: string;
  whatsapp: string;
  address: string;
  announcement: string;
  showAnnouncement: boolean;
  instagram: string;
  tiktok: string;
  facebook: string;
  tokopedia: string;
  linktree: string;
  lowStockThreshold: number;
}

export interface BuyerProfile {
  name: string;
  phone: string;
  address: string;
}

/* ───────────── Kontrak API ───────────── */

export interface CheckoutItemPayload {
  productId?: string;
  variant: string;
  quantity: number;
  /** Untuk item custom: data dari Custom Studio */
  custom?: { name: string; price: number; customNotes?: string };
}

export interface CheckoutPayload {
  buyerName: string;
  buyerPhone: string;
  buyerAddress: string;
  buyerNote?: string;
  voucherCode?: string;
  items: CheckoutItemPayload[];
}

/** Pesanan (custom) yang dicatat manual oleh admin setelah deal di WhatsApp */
export interface ManualOrderPayload {
  buyerName: string;
  buyerPhone: string;
  buyerAddress?: string;
  items: { name: string; detail?: string; quantity: number; price: number }[];
  shippingCost?: number;
  paymentMethod?: string;
  /** Status awal: sudah deal → Diproses; masih tanya-tanya → Menunggu Konfirmasi */
  status?: 'Menunggu Konfirmasi' | 'Diproses';
  adminNote?: string;
}

/** Perubahan pesanan dari Seller Centre */
export interface OrderPatch {
  status?: OrderStatus;
  note?: string;
  courier?: string;
  resi?: string;
  adminNote?: string;
  shippingCost?: number;
  paymentMethod?: string;
}

export interface PublicStoreData {
  products: Product[];
  vouchers: Voucher[];
  settings: StoreSettings;
}

export interface AdminStateData extends PublicStoreData {
  orders: StoreOrder[];
  adminUsername: string;
}

export interface BackupData {
  version: 1;
  exportedAt: string;
  products: Product[];
  orders: StoreOrder[];
  vouchers: Voucher[];
  settings: StoreSettings;
}
