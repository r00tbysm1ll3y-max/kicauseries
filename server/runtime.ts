import { dirname, resolve } from 'node:path';
import { Store } from './store/store.ts';
import { LocalFileStorage, SupabaseFileStorage, VercelBlobFileStorage, type FileStorage } from './files.ts';
import type { Driver } from './store/driver.ts';

/**
 * Pilih database & penyimpanan foto otomatis dari environment:
 *   DATABASE_URL                       → Postgres (Neon / Supabase / lainnya)  (kosong → file SQLite data/store.db)
 *   BLOB_READ_WRITE_TOKEN              → Vercel Blob untuk foto
 *   SUPABASE_URL + SUPABASE_SECRET_KEY → Supabase Storage untuk foto (bila tidak pakai Blob)
 *   (tidak ada keduanya)               → folder data/uploads
 */
export interface Runtime {
  store: Store;
  files: FileStorage;
}

export const DB_PATH = resolve(process.env.DB_PATH ?? 'data/store.db');

/**
 * Cari connection string Postgres. Integrasi Vercel (Neon/Supabase) kadang memberi nama lain
 * (POSTGRES_URL) atau awalan khusus (mis. KICAUSERIES_DATABASE_URL), jadi semuanya dikenali.
 * Versi "pooled" diutamakan; versi UNPOOLED / NON_POOLING hanya dipakai bila tidak ada yang lain.
 */
export function findDatabaseUrl(env: NodeJS.ProcessEnv = process.env): { name: string; url: string } | null {
  const isPg = (v?: string) => Boolean(v && /^postgres(ql)?:\/\//i.test(v.trim()));
  for (const name of ['DATABASE_URL', 'POSTGRES_URL']) if (isPg(env[name])) return { name, url: env[name]!.trim() };
  const keys = Object.keys(env).filter((k) => /(^|_)(DATABASE_URL|POSTGRES_URL)(_UNPOOLED|_NON_POOLING)?$/.test(k) && isPg(env[k]));
  const pooled = keys.find((k) => !/_UNPOOLED$|_NON_POOLING$/.test(k));
  const name = pooled ?? keys[0];
  if (name) return { name, url: env[name]!.trim() };
  // Awalan bebas dari integrasi Neon, mis. STORAGE_URL: variabel *_URL apa pun yang berisi alamat Postgres
  const anyUrl = Object.keys(env)
    .filter((k) => /_URL(_UNPOOLED|_NON_POOLING)?$/.test(k) && isPg(env[k]))
    .sort((a, b) => Number(/_UNPOOLED$|_NON_POOLING$/.test(a)) - Number(/_UNPOOLED$|_NON_POOLING$/.test(b)));
  return anyUrl[0] ? { name: anyUrl[0], url: env[anyUrl[0]]!.trim() } : null;
}

/** Cari token Vercel Blob (BLOB_READ_WRITE_TOKEN, atau <AWALAN>_READ_WRITE_TOKEN) */
export function findBlobToken(env: NodeJS.ProcessEnv = process.env): { name: string; token: string } | null {
  const ok = (v?: string) => Boolean(v && v.trim().startsWith('vercel_blob_rw_'));
  if (ok(env.BLOB_READ_WRITE_TOKEN)) return { name: 'BLOB_READ_WRITE_TOKEN', token: env.BLOB_READ_WRITE_TOKEN!.trim() };
  const name = Object.keys(env).find((k) => /(^|_)READ_WRITE_TOKEN$/.test(k) && ok(env[k]));
  return name ? { name, token: env[name]!.trim() } : null;
}
export const UPLOAD_DIR = resolve(dirname(DB_PATH), 'uploads');

export async function createRuntime(): Promise<Runtime> {
  const db = findDatabaseUrl();
  let driver: Driver;
  if (db) {
    const { PostgresDriver } = await import('./store/postgres.ts');
    driver = PostgresDriver.connect(db.url);
  } else {
    const { SqliteDriver } = await import('./store/sqlite.ts');
    driver = new SqliteDriver(DB_PATH);
  }
  const store = new Store(driver);
  await store.init();

  const blobToken = findBlobToken()?.token;
  const supaUrl = process.env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  const supaKey = (process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY)?.trim();
  const files: FileStorage = blobToken
    ? new VercelBlobFileStorage(blobToken, process.env.BLOB_ACCESS)
    : supaUrl && supaKey
      ? new SupabaseFileStorage(supaUrl, supaKey, process.env.SUPABASE_BUCKET?.trim() || 'produk')
      : new LocalFileStorage(UPLOAD_DIR);

  return { store, files };
}

/** Ringkasan untuk log saat server start */
export const describeRuntime = (rt: Runtime) =>
  `database: ${rt.store.kind === 'postgres' ? `Postgres (${findDatabaseUrl()?.name})` : `SQLite ${DB_PATH}`} · foto: ${
    rt.files.kind === 'vercel-blob' ? 'Vercel Blob' : rt.files.kind === 'supabase' ? 'Supabase Storage' : UPLOAD_DIR
  }`;
