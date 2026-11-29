# Kicau Series Store

Toko online + Seller Centre (admin). Frontend React + Vite, backend Node.js + SQLite bawaan (tanpa paket tambahan).

## Kebutuhan
- Node.js **23.6 atau lebih baru** (server ditulis TypeScript dan dijalankan langsung oleh Node).

## Menjalankan saat pengembangan
```
npm install
npm run dev
```
Buka http://localhost:5173. API (`/api/*`) ikut berjalan di server Vite yang sama.

## Menjalankan versi produksi
```
npm run build
npm start
```
Toko + API berjalan di http://localhost:3000.

Variabel lingkungan (opsional):

| Nama | Default | Keterangan |
|---|---|---|
| `PORT` | `3000` | Port server |
| `DB_PATH` | `data/store.db` | Lokasi file database SQLite |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | `admin` / `kicauseries123` | Hanya dipakai saat database **pertama kali** dibuat |

## Penting
- **Ganti password admin** di Seller Centre → Pengaturan → Akun Admin segera setelah online.
- Semua data toko ada di file `data/store.db`, dan foto yang diunggah admin ada di `data/uploads/`.
  **Jangan hapus folder `data/`** dan backup rutin (Seller Centre → Pengaturan → Unduh backup; foto di
  `data/uploads/` perlu disalin manual).
- Pasang di belakang HTTPS (mis. Nginx / Caddy / Cloudflare) agar cookie login aman. Jika memakai
  reverse proxy, teruskan header `X-Forwarded-Proto` dan `X-Forwarded-For`.
- Hosting harus punya penyimpanan disk permanen (VPS, Railway/Render dengan volume). Hosting
  statis/serverless (Netlify, Vercel) **tidak cocok** karena database berupa file.

## Deploy ke Vercel

Database Postgres (Neon) + foto di Vercel Blob. Panduan: [docs/DEPLOY-VERCEL.md](docs/DEPLOY-VERCEL.md).

## Integrasi Jubelio

Sudah disiapkan, tinggal diaktifkan dengan mengisi akses API di file `.env`.
Panduan lengkap & daftar data yang diambil: [docs/INTEGRASI-JUBELIO.md](docs/INTEGRASI-JUBELIO.md).

## Struktur
- `src/` — frontend (toko & Seller Centre)
- `server/db.ts` — penyimpanan SQLite, akun admin & sesi
- `server/api.ts` — endpoint API (checkout, lacak pesanan, ulasan, admin)
- `server/main.ts` — server produksi (API + file hasil build)
- `server/integrations/` — sinkronisasi produk (`sync.ts`) & konektor Jubelio (`jubelio.ts`)
