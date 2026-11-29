/**
 * Server produksi untuk VPS / komputer sendiri: melayani API (/api/*) + hasil build frontend (dist/).
 *   npm run build && npm start
 * Untuk Vercel tidak memakai file ini (lihat server/vercel.ts & docs/DEPLOY-VERCEL-SUPABASE.md).
 * Variabel lingkungan dibaca dari .env (lihat .env.example).
 */
import { createServer } from 'node:http';
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { createApi } from './api.ts';
import { createRuntime, describeRuntime } from './runtime.ts';

const PORT = Number(process.env.PORT ?? 3000);
const DIST = resolve('dist');

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
};

if (!existsSync(join(DIST, 'index.html'))) {
  console.error('Folder dist/ belum ada. Jalankan "npm run build" dulu.');
  process.exit(1);
}

const runtime = createRuntime();
runtime.then(
  (rt) => console.log(describeRuntime(rt)),
  (e) => {
    console.error('Gagal menyiapkan database:', e);
    process.exit(1);
  }
);
// index.html dipakai untuk halaman produk dengan pratinjau link (WhatsApp/Facebook)
const indexHtml = readFileSync(join(DIST, 'index.html'), 'utf8');
const api = createApi(runtime, { indexHtml: () => indexHtml });

const server = createServer((req, res) => {
  void api(req, res, () => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const rel = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, '');
    let file = join(DIST, rel);
    if (!file.startsWith(DIST) || !existsSync(file) || statSync(file).isDirectory()) file = join(DIST, 'index.html');
    const isAsset = file.includes(join(DIST, 'assets'));
    res.writeHead(200, {
      'Content-Type': MIME[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': isAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    createReadStream(file).pipe(res);
  });
});

server.listen(PORT, () => console.log(`Toko berjalan di http://localhost:${PORT}`));
