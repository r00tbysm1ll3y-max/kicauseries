import type { Driver } from './driver.ts';

/** Pengganti SqliteDriver di bundel Vercel: di serverless tidak ada disk permanen, jadi wajib Postgres. */
export class SqliteDriver {
  constructor() {
    throw new Error('DATABASE_URL belum diisi. Di Vercel, database wajib memakai Supabase Postgres (lihat docs/DEPLOY-VERCEL-SUPABASE.md).');
  }
}

export type _Unused = Driver;
