/**
 * Titik masuk fungsi serverless Vercel. Semua permintaan /api/* diarahkan ke sini.
 * Dibundel oleh scripts/build-vercel.ts menjadi .vercel/output/functions/api.func/index.mjs
 * Wajib: DATABASE_URL (Supabase Postgres). Disarankan: SUPABASE_URL + SUPABASE_SECRET_KEY (foto).
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApi } from './api.ts';
import { createRuntime } from './runtime.ts';

if (!process.env.DATABASE_URL) {
  console.error('[vercel] DATABASE_URL belum diisi — atur di Vercel → Settings → Environment Variables.');
}

const api = createApi(() => createRuntime());

export default function handler(req: IncomingMessage, res: ServerResponse) {
  return api(req, res);
}
