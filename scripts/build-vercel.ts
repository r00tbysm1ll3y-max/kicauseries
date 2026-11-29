/**
 * Build khusus Vercel (dipanggil oleh `npm run build:vercel`, lihat vercel.json).
 * Menghasilkan .vercel/output (Vercel Build Output API v3):
 *   static/                 → hasil build frontend (dist/)
 *   functions/api.func/     → API toko dibundel jadi satu file (server/vercel.ts)
 *   config.json             → aturan rute (+ jadwal cron sinkron Jubelio bila aktif)
 */
import { build } from 'vite';
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve('.');
const out = resolve(root, '.vercel/output');
const fnDir = resolve(out, 'functions/api.func');

if (!existsSync(resolve(root, 'dist/index.html'))) {
  console.error('dist/ belum ada — jalankan "npm run build" dulu.');
  process.exit(1);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(fnDir, { recursive: true });

// 1) Frontend
cpSync(resolve(root, 'dist'), resolve(out, 'static'), { recursive: true });

// 2) API → satu file ESM (semua dependensi ikut dibundel)
await build({
  configFile: false,
  logLevel: 'warn',
  publicDir: false, // foto & aset statis sudah ada di static/, tidak perlu ikut ke fungsi
  resolve: {
    // Vercel tidak punya disk permanen → driver SQLite diganti stub (wajib DATABASE_URL)
    alias: [{ find: /^\.\/store\/sqlite\.ts$/, replacement: resolve(root, 'server/store/sqlite-unavailable.ts') }],
  },
  ssr: { noExternal: true, target: 'node' },
  build: {
    ssr: resolve(root, 'server/vercel.ts'),
    outDir: fnDir,
    emptyOutDir: false,
    target: 'node22',
    minify: false,
    sourcemap: false,
    rollupOptions: { output: { format: 'es', entryFileNames: 'index.mjs', codeSplitting: false } },
  },
});

writeFileSync(resolve(fnDir, 'package.json'), JSON.stringify({ type: 'module' }, null, 2));
writeFileSync(
  resolve(fnDir, '.vc-config.json'),
  JSON.stringify(
    {
      runtime: 'nodejs22.x',
      handler: 'index.mjs',
      launcherType: 'Nodejs',
      shouldAddHelpers: false,
      maxDuration: 60,
      // Dekatkan dengan database Supabase (default Singapura)
      regions: [process.env.VERCEL_FUNCTION_REGION || 'sin1'],
    },
    null,
    2
  )
);

// 3) Rute: /api/* → fungsi, file statis apa adanya, sisanya → index.html (aplikasi satu halaman)
const jubelioOn = Boolean(process.env.JUBELIO_EMAIL && process.env.JUBELIO_PASSWORD);
const config = {
  version: 3,
  routes: [
    { src: '^/assets/(.*)$', headers: { 'cache-control': 'public, max-age=31536000, immutable' }, continue: true },
    { src: '^/products/(.*)$', headers: { 'cache-control': 'public, max-age=604800' }, continue: true },
    { src: '^/api/(.*)$', dest: '/api' },
    // Foto dari Blob store private disajikan oleh fungsi API
    { src: '^/uploads/(.*)$', dest: '/api' },
    { handle: 'filesystem' },
    { src: '^/(.*)$', dest: '/index.html' },
  ],
  // Sinkron Jubelio terjadwal. Paket Hobby Vercel: maks. sekali sehari (default 03.00 WIB).
  // Paket Pro: isi JUBELIO_CRON, mis. "*/30 * * * *". Wajib juga mengisi CRON_SECRET.
  ...(jubelioOn ? { crons: [{ path: '/api/cron/jubelio-sync', schedule: process.env.JUBELIO_CRON || '0 20 * * *' }] } : {}),
};
writeFileSync(resolve(out, 'config.json'), JSON.stringify(config, null, 2));

console.log(`✓ .vercel/output siap${jubelioOn ? ' (cron Jubelio aktif)' : ''}`);
