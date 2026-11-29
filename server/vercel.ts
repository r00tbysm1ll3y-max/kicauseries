/**
 * Titik masuk fungsi serverless Vercel. Semua permintaan /api/* diarahkan ke sini.
 * Dibundel oleh scripts/build-vercel.ts menjadi .vercel/output/functions/api.func/index.mjs
 * Wajib: database Postgres (DATABASE_URL / POSTGRES_URL / <AWALAN>_DATABASE_URL). Foto: Vercel Blob.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApi } from './api.ts';
import { runWithRequestContext } from './request-context.ts';
import { createRuntime, findBlobAuth, findDatabaseUrl } from './runtime.ts';

const db = findDatabaseUrl();
const blob = findBlobAuth();
console.log(
  `[vercel] database: ${db ? db.name : 'BELUM ADA (isi DATABASE_URL / hubungkan Neon)'} · foto: ${blob ? `Vercel Blob (${blob.name})` : 'Blob belum terhubung'}`
);

const api = createApi(() => createRuntime());

export default function handler(req: IncomingMessage, res: ServerResponse) {
  // Token OIDC Vercel (untuk Blob yang di-connect tanpa BLOB_READ_WRITE_TOKEN)
  const h = req.headers['x-vercel-oidc-token'];
  return runWithRequestContext({ oidcToken: Array.isArray(h) ? h[0] : h }, () => api(req, res));
}
