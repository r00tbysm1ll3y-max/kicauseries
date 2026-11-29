import postgres from 'postgres';
import type { Product, StoreOrder, Voucher } from '../../src/types/shop.ts';
import { phoneKey, type Driver } from './driver.ts';

type Sql = postgres.Sql;

const ROLLBACK = Symbol('rollback');

/**
 * Penyimpanan Supabase Postgres (atau Postgres lain).
 * DATABASE_URL: pakai "Connection pooling" Supabase (port 6543, mode transaction) untuk Vercel.
 */
export class PostgresDriver implements Driver {
  readonly kind = 'postgres' as const;

  private readonly sql: Sql;
  private readonly inTx: boolean;

  private constructor(sql: Sql, inTx: boolean) {
    this.sql = sql;
    this.inTx = inTx;
  }

  static connect(url: string): PostgresDriver {
    const sql = postgres(url, {
      prepare: false, // wajib untuk pooler Supabase (pgbouncer mode transaction)
      max: Number(process.env.DATABASE_POOL_MAX) || (process.env.VERCEL ? 1 : 5),
      idle_timeout: 20,
      connect_timeout: 15,
      onnotice: () => undefined,
    });
    return new PostgresDriver(sql, false);
  }

  async end() {
    await this.sql.end({ timeout: 5 });
  }

  /** Parameter jsonb. JANGAN pakai `${JSON.stringify(x)}::jsonb` — itu tersimpan sebagai teks JSON (dobel encode). */
  private json(value: unknown) {
    return this.sql.json(JSON.parse(JSON.stringify(value)) as postgres.JSONValue);
  }

  /** Baca kolom jsonb (antisipasi data lama yang tersimpan sebagai teks JSON) */
  private static parse<T>(v: unknown): T {
    return (typeof v === 'string' ? JSON.parse(v) : v) as T;
  }

  async createSchema() {
    await this.sql`CREATE TABLE IF NOT EXISTS products (id text PRIMARY KEY, sort integer NOT NULL, data jsonb NOT NULL)`;
    await this.sql`CREATE TABLE IF NOT EXISTS orders (id text PRIMARY KEY, created_ts bigint NOT NULL, phone text NOT NULL, data jsonb NOT NULL)`;
    await this.sql`CREATE INDEX IF NOT EXISTS orders_phone ON orders(phone)`;
    await this.sql`CREATE INDEX IF NOT EXISTS orders_created ON orders(created_ts DESC)`;
    await this.sql`CREATE TABLE IF NOT EXISTS vouchers (code text PRIMARY KEY, sort integer NOT NULL, data jsonb NOT NULL)`;
    await this.sql`CREATE TABLE IF NOT EXISTS kv (key text PRIMARY KEY, data jsonb NOT NULL)`;
    await this.sql`CREATE TABLE IF NOT EXISTS sessions (token_hash text PRIMARY KEY, expires bigint NOT NULL)`;
    // Tabel hanya diakses server (bukan dari browser): aktifkan RLS tanpa policy agar API publik Supabase tidak bisa membacanya
    for (const t of ['products', 'orders', 'vouchers', 'kv', 'sessions']) {
      await this.sql.unsafe(`ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY`);
    }
  }

  async lockForInit() {
    await this.sql`SELECT pg_advisory_xact_lock(727274)`;
  }

  async tx<T>(fn: (d: Driver) => Promise<T>, opts: { rollback?: boolean } = {}): Promise<T> {
    if (this.inTx) return fn(this);
    let result: T | undefined;
    try {
      await this.sql.begin(async (t) => {
        result = await fn(new PostgresDriver(t as unknown as Sql, true));
        if (opts.rollback) throw ROLLBACK;
      });
    } catch (e) {
      if (e !== ROLLBACK) throw e;
    }
    return result as T;
  }

  async getKv<T>(key: string) {
    const [row] = await this.sql<{ data: T }[]>`SELECT data FROM kv WHERE key = ${key}`;
    return row ? PostgresDriver.parse<typeof row.data>(row.data) : undefined;
  }
  async setKv(key: string, value: unknown) {
    await this.sql`INSERT INTO kv (key, data) VALUES (${key}, ${this.json(value)})
      ON CONFLICT (key) DO UPDATE SET data = excluded.data`;
  }

  async listProducts() {
    return (await this.sql<{ data: Product }[]>`SELECT data FROM products ORDER BY sort ASC`).map((r) => PostgresDriver.parse<typeof r.data>(r.data));
  }
  async getProduct(id: string) {
    // Di dalam transaksi baris dikunci (FOR UPDATE) agar dua pesanan tidak memotong stok bersamaan secara salah
    const [row] = this.inTx
      ? await this.sql<{ data: Product }[]>`SELECT data FROM products WHERE id = ${id} FOR UPDATE`
      : await this.sql<{ data: Product }[]>`SELECT data FROM products WHERE id = ${id}`;
    return row ? PostgresDriver.parse<typeof row.data>(row.data) : undefined;
  }
  async putProduct(p: Product, sort?: number) {
    const s = sort ?? null;
    await this.sql`INSERT INTO products (id, sort, data)
      VALUES (${p.id}, COALESCE(${s}::int, (SELECT COALESCE(MIN(sort), 1) - 1 FROM products)), ${this.json(p)})
      ON CONFLICT (id) DO UPDATE SET data = excluded.data,
        sort = CASE WHEN ${s}::int IS NULL THEN products.sort ELSE excluded.sort END`;
  }
  async deleteProduct(id: string) {
    await this.sql`DELETE FROM products WHERE id = ${id}`;
  }
  async clearProducts() {
    await this.sql`DELETE FROM products`;
  }

  async listOrders() {
    return (await this.sql<{ data: StoreOrder }[]>`SELECT data FROM orders ORDER BY created_ts DESC`).map((r) => PostgresDriver.parse<typeof r.data>(r.data));
  }
  async getOrder(id: string) {
    // Di dalam transaksi: kunci pesanan agar klik ganda "Diproses" tidak memotong stok dua kali
    const [row] = this.inTx
      ? await this.sql<{ data: StoreOrder }[]>`SELECT data FROM orders WHERE id = ${id} FOR UPDATE`
      : await this.sql<{ data: StoreOrder }[]>`SELECT data FROM orders WHERE id = ${id}`;
    return row ? PostgresDriver.parse<typeof row.data>(row.data) : undefined;
  }
  async putOrder(o: StoreOrder) {
    await this.sql`INSERT INTO orders (id, created_ts, phone, data)
      VALUES (${o.id}, ${o.createdAtTs ?? 0}, ${phoneKey(o.buyerPhone)}, ${this.json(o)})
      ON CONFLICT (id) DO UPDATE SET data = excluded.data, phone = excluded.phone`;
  }
  async deleteOrder(id: string) {
    await this.sql`DELETE FROM orders WHERE id = ${id}`;
  }
  async clearOrders() {
    await this.sql`DELETE FROM orders`;
  }

  async listVouchers() {
    return (await this.sql<{ data: Voucher }[]>`SELECT data FROM vouchers ORDER BY sort ASC`).map((r) => PostgresDriver.parse<typeof r.data>(r.data));
  }
  async getVoucher(code: string) {
    const [row] = await this.sql<{ data: Voucher }[]>`SELECT data FROM vouchers WHERE code = ${code}`;
    return row ? PostgresDriver.parse<typeof row.data>(row.data) : undefined;
  }
  async putVoucher(v: Voucher, sort?: number) {
    const s = sort ?? null;
    await this.sql`INSERT INTO vouchers (code, sort, data)
      VALUES (${v.code}, COALESCE(${s}::int, (SELECT COALESCE(MIN(sort), 1) - 1 FROM vouchers)), ${this.json(v)})
      ON CONFLICT (code) DO UPDATE SET data = excluded.data,
        sort = CASE WHEN ${s}::int IS NULL THEN vouchers.sort ELSE excluded.sort END`;
  }
  async deleteVoucher(code: string) {
    await this.sql`DELETE FROM vouchers WHERE code = ${code}`;
  }
  async clearVouchers() {
    await this.sql`DELETE FROM vouchers`;
  }

  async insertSession(tokenHash: string, expires: number) {
    await this.sql`INSERT INTO sessions (token_hash, expires) VALUES (${tokenHash}, ${expires})`;
  }
  async getSessionExpiry(tokenHash: string) {
    const [row] = await this.sql<{ expires: string }[]>`SELECT expires FROM sessions WHERE token_hash = ${tokenHash}`;
    return row ? Number(row.expires) : undefined;
  }
  async deleteSession(tokenHash: string) {
    await this.sql`DELETE FROM sessions WHERE token_hash = ${tokenHash}`;
  }
  async purgeSessions(now: number) {
    await this.sql`DELETE FROM sessions WHERE expires < ${now}`;
  }
}
