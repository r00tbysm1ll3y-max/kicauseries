import type { Product, StoreOrder, Voucher } from '../../src/types/shop.ts';

/**
 * Penyimpanan tingkat rendah (dokumen JSON per tabel). Ada dua implementasi:
 * - SqliteDriver  → file lokal (development / VPS)
 * - PostgresDriver → Supabase Postgres (online / Vercel)
 * Semua logika bisnis ada di Store (store.ts) dan tidak tahu database mana yang dipakai.
 */
export interface Driver {
  readonly kind: 'sqlite' | 'postgres';
  /** Buat tabel bila belum ada (dipanggil di dalam transaksi init) */
  createSchema(): Promise<void>;
  /** Kunci eksklusif selama transaksi init (hindari dua server menjalankan migrasi bersamaan) */
  lockForInit(): Promise<void>;
  /** Jalankan fn dalam satu transaksi. rollback:true = batalkan di akhir (untuk uji coba / dry run). */
  tx<T>(fn: (d: Driver) => Promise<T>, opts?: { rollback?: boolean }): Promise<T>;

  getKv<T>(key: string): Promise<T | undefined>;
  setKv(key: string, value: unknown): Promise<void>;

  listProducts(): Promise<Product[]>;
  getProduct(id: string): Promise<Product | undefined>;
  /** sort kosong: produk baru di paling atas, produk lama tetap di posisinya */
  putProduct(p: Product, sort?: number): Promise<void>;
  deleteProduct(id: string): Promise<void>;
  clearProducts(): Promise<void>;

  listOrders(): Promise<StoreOrder[]>;
  getOrder(id: string): Promise<StoreOrder | undefined>;
  putOrder(o: StoreOrder): Promise<void>;
  deleteOrder(id: string): Promise<void>;
  clearOrders(): Promise<void>;

  listVouchers(): Promise<Voucher[]>;
  getVoucher(code: string): Promise<Voucher | undefined>;
  putVoucher(v: Voucher, sort?: number): Promise<void>;
  deleteVoucher(code: string): Promise<void>;
  clearVouchers(): Promise<void>;

  insertSession(tokenHash: string, expires: number): Promise<void>;
  getSessionExpiry(tokenHash: string): Promise<number | undefined>;
  deleteSession(tokenHash: string): Promise<void>;
  purgeSessions(now: number): Promise<void>;
}

/** No. HP dinormalkan untuk kolom pencarian pesanan */
export const phoneKey = (phone: string) => phone.replace(/\D/g, '').replace(/^62/, '0');
