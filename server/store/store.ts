import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import {
  DEFAULT_SETTINGS,
  INITIAL_ORDERS,
  PRODUCTS as INITIAL_PRODUCTS,
  VOUCHERS as INITIAL_VOUCHERS,
} from '../../src/data/catalog.ts';
import type { OrderStatus, Product, StoreOrder, StoreSettings, Voucher } from '../../src/types/shop.ts';
import type { Driver } from './driver.ts';

export interface AdminAccount {
  username: string;
  salt: string;
  hash: string;
}

const LEGACY_STATUS: Record<string, OrderStatus> = {
  'Menunggu Pembayaran': 'Menunggu Konfirmasi',
  'Perlu Dikemas': 'Diproses',
};

/** Sesuaikan pesanan dari format lama (status & penanda stok). */
export const normalizeOrder = (raw: StoreOrder): StoreOrder => {
  const o = raw as StoreOrder & { stockRestored?: boolean };
  const status = LEGACY_STATUS[o.status] ?? o.status;
  // Format lama: stok dipotong saat checkout, dikembalikan (stockRestored) saat dibatalkan
  const stockDeducted = o.stockDeducted ?? (status === 'Dibatalkan' ? !o.stockRestored : true);
  const { stockRestored: _legacy, ...rest } = o;
  void _legacy;
  return {
    ...rest,
    status,
    stockDeducted,
    history: o.history?.map((h) => ({ ...h, status: LEGACY_STATUS[h.status] ?? h.status })),
  };
};

const hashPassword = (password: string, salt: string) => scryptSync(password, salt, 64).toString('hex');
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

/**
 * Logika penyimpanan toko (seed, migrasi, pengaturan, akun admin, sesi).
 * Tidak bergantung pada jenis database — semua akses lewat Driver.
 */
export class Store {
  readonly driver: Driver;
  constructor(driver: Driver) {
    this.driver = driver;
  }

  get kind() {
    return this.driver.kind;
  }

  /** Siapkan tabel, isi data awal & jalankan migrasi sekali (aman dipanggil berkali-kali / paralel). */
  async init() {
    await this.driver.tx(async (d) => {
      await d.lockForInit();
      await d.createSchema();
      const s = new Store(d);
      if (!(await d.getKv('seeded'))) {
        await s.replaceAll(INITIAL_PRODUCTS, INITIAL_ORDERS, INITIAL_VOUCHERS);
        if (!(await d.getKv('settings'))) await d.setKv('settings', DEFAULT_SETTINGS);
        // Database baru sudah berisi katalog terbaru → migrasi lama tidak perlu dijalankan
        for (const k of ['seeded', 'migrated_wa_v1', 'catalog_tokopedia_v1', 'no_promo_v1', 'no_strike_price_v1', 'source_tag_v1'])
          await d.setKv(k, true);
      }
      await s.runLegacyMigrations();
      if (!(await d.getKv<AdminAccount>('admin'))) {
        // Akun awal (WAJIB diganti dari Seller Centre → Pengaturan)
        await s.setAdmin(process.env.ADMIN_USERNAME ?? 'admin', process.env.ADMIN_PASSWORD ?? 'kicauseries123');
      }
    });
  }

  /** Migrasi dari versi web sebelumnya (hanya berpengaruh pada database lama). */
  private async runLegacyMigrations() {
    const d = this.driver;
    if (!(await d.getKv('migrated_wa_v1'))) {
      for (const o of await d.listOrders()) await d.putOrder(normalizeOrder(o));
      await d.setKv('migrated_wa_v1', true);
    }
    if (!(await d.getKv('catalog_tokopedia_v1'))) {
      await d.clearProducts();
      for (const [i, p] of INITIAL_PRODUCTS.entries()) await d.putProduct(p, i);
      await d.setKv('catalog_tokopedia_v1', true);
    }
    if (!(await d.getKv('no_promo_v1'))) {
      for (const code of ['KICAUMANIA10', 'POTONG50RB', 'PACKINGKAYU']) await d.deleteVoucher(code);
      for (const p of await d.listProducts()) if (p.isFlashSale) await d.putProduct({ ...p, isFlashSale: false, flashStockPercent: undefined });
      const s = await this.getSettings();
      await this.setSettings({
        ...s,
        announcement: s.announcement.includes('KICAUMANIA10') ? DEFAULT_SETTINGS.announcement : s.announcement,
        tagline: s.tagline.includes('Custom Design Studio') ? DEFAULT_SETTINGS.tagline : s.tagline,
      });
      await d.setKv('no_promo_v1', true);
    }
    if (!(await d.getKv('no_strike_price_v1'))) {
      for (const p of await d.listProducts())
        if (p.originalPrice || p.discountPercent) await d.putProduct({ ...p, originalPrice: undefined, discountPercent: undefined });
      await d.setKv('no_strike_price_v1', true);
    }
    if (!(await d.getKv('source_tag_v1'))) {
      for (const p of await d.listProducts())
        if (!p.source) await d.putProduct({ ...p, source: p.id.startsWith('tp-') ? 'tokopedia' : 'manual' });
      await d.setKv('source_tag_v1', true);
    }
  }

  /** Jalankan fn dalam satu transaksi. rollback:true = hanya uji coba, tidak disimpan. */
  tx<T>(fn: (s: Store) => Promise<T>, opts?: { rollback?: boolean }): Promise<T> {
    return this.driver.tx((d) => fn(new Store(d)), opts);
  }

  /* ── passthrough data ── */
  getKv<T>(key: string) {
    return this.driver.getKv<T>(key);
  }
  setKv(key: string, value: unknown) {
    return this.driver.setKv(key, value);
  }
  listProducts() {
    return this.driver.listProducts();
  }
  getProduct(id: string) {
    return this.driver.getProduct(id);
  }
  putProduct(p: Product, sort?: number) {
    return this.driver.putProduct(p, sort);
  }
  deleteProduct(id: string) {
    return this.driver.deleteProduct(id);
  }
  listOrders() {
    return this.driver.listOrders();
  }
  getOrder(id: string) {
    return this.driver.getOrder(id);
  }
  putOrder(o: StoreOrder) {
    return this.driver.putOrder(o);
  }
  deleteOrder(id: string) {
    return this.driver.deleteOrder(id);
  }
  listVouchers() {
    return this.driver.listVouchers();
  }
  getVoucher(code: string) {
    return this.driver.getVoucher(code);
  }
  putVoucher(v: Voucher, sort?: number) {
    return this.driver.putVoucher(v, sort);
  }
  deleteVoucher(code: string) {
    return this.driver.deleteVoucher(code);
  }

  /** Ganti seluruh produk, pesanan & voucher (restore backup / reset). Panggil di dalam tx. */
  async replaceAll(products: Product[], orders: StoreOrder[], vouchers: Voucher[]) {
    const d = this.driver;
    await d.clearProducts();
    await d.clearOrders();
    await d.clearVouchers();
    for (const [i, p] of products.entries()) await d.putProduct(p, i);
    for (const o of orders) await d.putOrder(normalizeOrder(o));
    for (const [i, v] of vouchers.entries()) await d.putVoucher(v, i);
  }

  /* ── pengaturan ── */
  async getSettings(): Promise<StoreSettings> {
    const stored = ((await this.driver.getKv<Record<string, unknown>>('settings')) ?? {}) as Record<string, unknown>;
    const clean = { ...DEFAULT_SETTINGS } as unknown as Record<string, unknown>;
    // Hanya ambil field yang masih dipakai (buang field lama seperti rekening/ongkir)
    for (const k of Object.keys(DEFAULT_SETTINGS)) if (typeof stored[k] === typeof clean[k]) clean[k] = stored[k];
    return clean as unknown as StoreSettings;
  }
  setSettings(s: StoreSettings) {
    return this.driver.setKv('settings', s);
  }

  /* ── akun admin ── */
  async getAdmin(): Promise<AdminAccount> {
    return (await this.driver.getKv<AdminAccount>('admin'))!;
  }
  async setAdmin(username: string, password: string) {
    const salt = randomBytes(16).toString('hex');
    await this.driver.setKv('admin', { username, salt, hash: hashPassword(password, salt) } satisfies AdminAccount);
  }
  async setAdminUsername(username: string) {
    await this.driver.setKv('admin', { ...(await this.getAdmin()), username });
  }
  async verifyAdmin(username: string, password: string): Promise<boolean> {
    const a = await this.getAdmin();
    const expected = Buffer.from(a.hash, 'hex');
    const actual = Buffer.from(hashPassword(password, a.salt), 'hex');
    const userOk = username.trim().toLowerCase() === a.username.trim().toLowerCase();
    return timingSafeEqual(expected, actual) && userOk;
  }

  /* ── sesi login ── */
  async createSession(ttlMs: number): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    await this.driver.purgeSessions(Date.now());
    await this.driver.insertSession(sha256(token), Date.now() + ttlMs);
    return token;
  }
  async isValidSession(token: string | undefined): Promise<boolean> {
    if (!token) return false;
    const exp = await this.driver.getSessionExpiry(sha256(token));
    return Boolean(exp && exp > Date.now());
  }
  async deleteSession(token: string | undefined) {
    if (token) await this.driver.deleteSession(sha256(token));
  }
}
