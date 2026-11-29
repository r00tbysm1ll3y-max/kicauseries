import { dirname, resolve } from 'node:path';
import { Store } from './store/store.ts';
import { LocalFileStorage, SupabaseFileStorage, type FileStorage } from './files.ts';
import type { Driver } from './store/driver.ts';

/**
 * Pilih database & penyimpanan foto otomatis dari environment:
 *   DATABASE_URL                       → Supabase Postgres   (kosong → file SQLite data/store.db)
 *   SUPABASE_URL + SUPABASE_SECRET_KEY → Supabase Storage    (kosong → folder data/uploads)
 */
export interface Runtime {
  store: Store;
  files: FileStorage;
}

export const DB_PATH = resolve(process.env.DB_PATH ?? 'data/store.db');
export const UPLOAD_DIR = resolve(dirname(DB_PATH), 'uploads');

export async function createRuntime(): Promise<Runtime> {
  const dbUrl = process.env.DATABASE_URL?.trim();
  let driver: Driver;
  if (dbUrl) {
    const { PostgresDriver } = await import('./store/postgres.ts');
    driver = PostgresDriver.connect(dbUrl);
  } else {
    const { SqliteDriver } = await import('./store/sqlite.ts');
    driver = new SqliteDriver(DB_PATH);
  }
  const store = new Store(driver);
  await store.init();

  const supaUrl = process.env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  const supaKey = (process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY)?.trim();
  const files: FileStorage =
    supaUrl && supaKey
      ? new SupabaseFileStorage(supaUrl, supaKey, process.env.SUPABASE_BUCKET?.trim() || 'produk')
      : new LocalFileStorage(UPLOAD_DIR);

  return { store, files };
}

/** Ringkasan untuk log saat server start */
export const describeRuntime = (rt: Runtime) =>
  `database: ${rt.store.kind === 'postgres' ? 'Postgres (DATABASE_URL)' : `SQLite ${DB_PATH}`} · foto: ${
    rt.files.kind === 'supabase' ? 'Supabase Storage' : UPLOAD_DIR
  }`;
