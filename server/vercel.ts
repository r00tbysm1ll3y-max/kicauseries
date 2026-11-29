/**
 * Titik masuk fungsi serverless Vercel. Semua permintaan /api/* diarahkan ke sini.
 * Dibundel oleh scripts/build-vercel.ts menjadi .vercel/output/functions/api.func/index.mjs
 * Wajib: database Postgres (DATABASE_URL / POSTGRES_URL / <AWALAN>_DATABASE_URL). Foto: Vercel Blob.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApi } from './api.ts';
import { createRuntime, findBlobToken, findDatabaseUrl } from './runtime.ts';

const db = findDatabaseUrl();
const blob = findBlobToken();
console.log(
  `[vercel] database: ${db ? db.name : 'BELUM ADA (isi DATABASE_URL / hubungkan Neon)'} · foto: ${blob ? `Vercel Blob (${blob.name})` : 'tidak ada token Blob'}`
);

const api = createApi(() => createRuntime());

export default function handler(req: IncomingMessage, res: ServerResponse) {
  return api(req, res);
}
