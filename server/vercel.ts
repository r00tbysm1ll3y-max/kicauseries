/**
 * Titik masuk fungsi serverless Vercel. Semua permintaan /api/*, /uploads/*, /produk/*,
 * /sitemap.xml & /robots.txt diarahkan ke sini.
 * Dibundel oleh scripts/build-vercel.ts menjadi .vercel/output/functions/api.func/index.mjs
 * Wajib: database Postgres (DATABASE_URL / POSTGRES_URL / <AWALAN>_DATABASE_URL). Foto: Vercel Blob.
 */
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApi } from './api.ts';
import { runWithRequestContext } from './request-context.ts';
import { createRuntime, findBlobAuth, findDatabaseUrl } from './runtime.ts';

const db = findDatabaseUrl();
const blob = findBlobAuth();
console.log(
  `[vercel] database: ${db ? db.name : 'BELUM ADA (isi DATABASE_URL / hubungkan Neon)'} · foto: ${blob ? `Vercel Blob (${blob.name})` : 'Blob belum terhubung'}`
);

/** index.html hasil build disalin ke samping file fungsi ini oleh scripts/build-vercel.ts */
let indexHtml: string | null | undefined;
const loadIndexHtml = () => {
  if (indexHtml === undefined) {
    try {
      // (sengaja tidak memakai `new URL('./index.html', import.meta.url)` agar tidak diproses bundler)
      indexHtml = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'index.html'), 'utf8');
    } catch (e) {
      console.error('[vercel] index.html tidak ditemukan di fungsi', e);
      indexHtml = null;
    }
  }
  return indexHtml;
};

const api = createApi(() => createRuntime(), { indexHtml: loadIndexHtml });

export default function handler(req: IncomingMessage, res: ServerResponse) {
  // Token OIDC Vercel (untuk Blob yang di-connect tanpa BLOB_READ_WRITE_TOKEN)
  const h = req.headers['x-vercel-oidc-token'];
  return runWithRequestContext({ oidcToken: Array.isArray(h) ? h[0] : h }, () => api(req, res));
}
