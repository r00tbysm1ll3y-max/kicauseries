import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Product, StoreOrder, Voucher } from '../../src/types/shop.ts';
import { phoneKey, type Driver } from './driver.ts';

/** Penyimpanan file SQLite (bawaan Node, tanpa dependensi). Untuk development & VPS. */
export class SqliteDriver implements Driver {
  readonly kind = 'sqlite' as const;
  private readonly db: DatabaseSync;
  private depth = 0;

  constructor(path: string) {
    mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
  }

  async createSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS products (id TEXT PRIMARY KEY, sort INTEGER NOT NULL, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, created_ts INTEGER NOT NULL, phone TEXT NOT NULL, data TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS orders_phone ON orders(phone);
      CREATE TABLE IF NOT EXISTS vouchers (code TEXT PRIMARY KEY, sort INTEGER NOT NULL, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, expires INTEGER NOT NULL);
    `);
  }

  async lockForInit() {
    // BEGIN IMMEDIATE di tx() sudah mengunci database
  }

  async tx<T>(fn: (d: Driver) => Promise<T>, opts: { rollback?: boolean } = {}): Promise<T> {
    if (this.depth > 0) return fn(this); // transaksi bertingkat → ikut transaksi luar
    this.db.exec('BEGIN IMMEDIATE');
    this.depth++;
    try {
      const r = await fn(this);
      this.db.exec(opts.rollback ? 'ROLLBACK' : 'COMMIT');
      return r;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    } finally {
      this.depth--;
    }
  }

  private all<T>(sql: string, ...params: (string | number)[]): T[] {
    return (this.db.prepare(sql).all(...params) as { data: string }[]).map((r) => JSON.parse(r.data) as T);
  }
  private one<T>(sql: string, ...params: (string | number)[]): T | undefined {
    const row = this.db.prepare(sql).get(...params) as { data: string } | undefined;
    return row ? (JSON.parse(row.data) as T) : undefined;
  }
  private nextSort(table: 'products' | 'vouchers') {
    return ((this.db.prepare(`SELECT MIN(sort) AS m FROM ${table}`).get() as { m: number | null }).m ?? 1) - 1;
  }

  async getKv<T>(key: string) {
    return this.one<T>('SELECT data FROM kv WHERE key = ?', key);
  }
  async setKv(key: string, value: unknown) {
    this.db.prepare('INSERT INTO kv (key, data) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET data = excluded.data').run(key, JSON.stringify(value));
  }

  async listProducts() {
    return this.all<Product>('SELECT data FROM products ORDER BY sort ASC');
  }
  async getProduct(id: string) {
    return this.one<Product>('SELECT data FROM products WHERE id = ?', id);
  }
  async putProduct(p: Product, sort?: number) {
    const existing = this.db.prepare('SELECT sort FROM products WHERE id = ?').get(p.id) as { sort: number } | undefined;
    const s = sort ?? existing?.sort ?? this.nextSort('products');
    this.db
      .prepare('INSERT INTO products (id, sort, data) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, sort = excluded.sort')
      .run(p.id, s, JSON.stringify(p));
  }
  async deleteProduct(id: string) {
    this.db.prepare('DELETE FROM products WHERE id = ?').run(id);
  }
  async clearProducts() {
    this.db.exec('DELETE FROM products');
  }

  async listOrders() {
    return this.all<StoreOrder>('SELECT data FROM orders ORDER BY created_ts DESC');
  }
  async getOrder(id: string) {
    return this.one<StoreOrder>('SELECT data FROM orders WHERE id = ?', id);
  }
  async putOrder(o: StoreOrder) {
    this.db
      .prepare('INSERT INTO orders (id, created_ts, phone, data) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, phone = excluded.phone')
      .run(o.id, o.createdAtTs ?? 0, phoneKey(o.buyerPhone), JSON.stringify(o));
  }
  async deleteOrder(id: string) {
    this.db.prepare('DELETE FROM orders WHERE id = ?').run(id);
  }
  async clearOrders() {
    this.db.exec('DELETE FROM orders');
  }

  async listVouchers() {
    return this.all<Voucher>('SELECT data FROM vouchers ORDER BY sort ASC');
  }
  async getVoucher(code: string) {
    return this.one<Voucher>('SELECT data FROM vouchers WHERE code = ?', code);
  }
  async putVoucher(v: Voucher, sort?: number) {
    const existing = this.db.prepare('SELECT sort FROM vouchers WHERE code = ?').get(v.code) as { sort: number } | undefined;
    const s = sort ?? existing?.sort ?? this.nextSort('vouchers');
    this.db
      .prepare('INSERT INTO vouchers (code, sort, data) VALUES (?, ?, ?) ON CONFLICT(code) DO UPDATE SET data = excluded.data, sort = excluded.sort')
      .run(v.code, s, JSON.stringify(v));
  }
  async deleteVoucher(code: string) {
    this.db.prepare('DELETE FROM vouchers WHERE code = ?').run(code);
  }
  async clearVouchers() {
    this.db.exec('DELETE FROM vouchers');
  }

  async insertSession(tokenHash: string, expires: number) {
    this.db.prepare('INSERT INTO sessions (token_hash, expires) VALUES (?, ?)').run(tokenHash, expires);
  }
  async getSessionExpiry(tokenHash: string) {
    const row = this.db.prepare('SELECT expires FROM sessions WHERE token_hash = ?').get(tokenHash) as { expires: number } | undefined;
    return row?.expires;
  }
  async deleteSession(tokenHash: string) {
    this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
  }
  async purgeSessions(now: number) {
    this.db.prepare('DELETE FROM sessions WHERE expires < ?').run(now);
  }
}
