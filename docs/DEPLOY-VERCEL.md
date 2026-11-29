# Deploy ke Vercel

Web ini berjalan di Vercel dengan:

| Kebutuhan | Layanan | Environment variable |
|---|---|---|
| Database (produk, pesanan, akun admin) | **Postgres** — disarankan **Neon** dari Vercel Marketplace (gratis) | `DATABASE_URL` |
| Foto produk yang diunggah admin / dari Jubelio | **Vercel Blob** | `<AWALAN>_STORE_ID` (+ OIDC otomatis) atau `BLOB_READ_WRITE_TOKEN` |

> Vercel Blob hanya untuk file. Database tetap butuh Postgres — Blob tidak bisa menggantikannya.

## Langkah

1. **Import repo** di Vercel → Add New → Project → pilih repo GitHub `kicauseries`.
   Framework Preset: **Other**. Build command otomatis dari `vercel.json` (`npm run build:vercel`).
2. **Database (Neon):** Project → **Storage** → Create Database → **Neon** → Connect to project
   (region **Singapore** bila ada). Vercel otomatis mengisi `DATABASE_URL`.
3. **Foto (Blob):** Project → **Storage** → Create → **Blob** → Connect to project.
   Vercel otomatis mengisi `<AWALAN>_STORE_ID` (atau `BLOB_READ_WRITE_TOKEN`) — keduanya dikenali.
   Store **Public** maupun **Private** sama-sama didukung (foto private disajikan lewat `/uploads/...`).
4. **Akun admin awal:** Settings → Environment Variables → tambahkan
   `ADMIN_USERNAME` dan `ADMIN_PASSWORD` (password baru, min. 8 karakter). Centang **Production**.
5. **Redeploy:** Deployments → deployment terbaru → ⋯ → **Redeploy**
   (environment variable baru hanya berlaku untuk deployment berikutnya).
6. Buka web. Saat pertama dibuka, tabel database & katalog 106 produk dibuat otomatis.
   Masuk Seller Centre di `https://<domain>/#admin`.

## Bila muncul "Toko belum bisa dimuat"

Pesan di layar menyebut penyebabnya, mis.:

| Pesan | Perbaikan |
|---|---|
| DATABASE_URL belum diisi | Hubungkan Neon (langkah 2) atau isi `DATABASE_URL`, lalu Redeploy |
| Alamat database tidak ditemukan / tidak bisa dihubungi | Periksa host & port di `DATABASE_URL`. Supabase: pakai **Transaction pooler** (port 6543) |
| Username atau password database salah | Salin ulang connection string dari penyedia database |
| Format DATABASE_URL tidak valid | Password berisi karakter khusus — reset password database (huruf & angka saja) |

Detail lengkap ada di Vercel → **Logs** (cari `[api] gagal menyiapkan database`).

## Memindahkan data dari komputer lokal

Database online dimulai dengan katalog bawaan. Untuk memindahkan pesanan/pengaturan dari versi lokal:
Seller Centre lokal → Pengaturan → **Unduh backup**, lalu di web online → Pengaturan → **Pulihkan dari file backup**
(batas ukuran file di Vercel ±4 MB).

## Catatan

- Fungsi API diset di region Singapura (`sin1`) agar dekat dengan database. Ubah lewat `VERCEL_FUNCTION_REGION` bila perlu.
- Jubelio: lihat [INTEGRASI-JUBELIO.md](INTEGRASI-JUBELIO.md). Di Vercel, sinkron berkala memakai Vercel Cron
  (`CRON_SECRET` wajib; paket Hobby maks. sekali sehari).

## Foto, video & penyimpanan

- Foto yang diunggah admin **dikompres otomatis di browser** (maks. 1600 px, WebP) — foto HP 2–5 MB biasanya jadi 200–400 KB.
- Video produk (maks. 3 menit) **dikompres otomatis** ke MP4 720p (H.264) lalu diunggah **langsung dari browser ke Vercel Blob**
  (tidak lewat server, jadi tidak kena batas 4,5 MB). Butuh Chrome/Edge/Safari versi baru.
- Saat produk dihapus, atau foto/videonya diganti/dihapus, file di Blob **ikut terhapus otomatis**
  (kecuali masih dipakai produk lain, mis. hasil "Duplikat"). Form produk yang dibatalkan juga membuang file yang sempat diunggah.
- Seller Centre → Pengaturan → **Penyimpanan Foto & Video**: lihat pemakaian & bersihkan file yang tidak dipakai.
- Foto katalog bawaan (106 produk awal, folder `public/products/`) ikut di dalam website, tidak memakai kuota Blob.

## Link produk, Google & statistik

- Tiap produk punya link sendiri: `https://<domain>/produk/<id>/<nama-produk>` — saat dibagikan di WhatsApp/Facebook
  muncul foto, nama & harga.
- `https://<domain>/sitemap.xml` & `/robots.txt` dibuat otomatis. Daftarkan domain di
  [Google Search Console](https://search.google.com/search-console) lalu kirim sitemap tersebut.
- Statistik pengunjung: Vercel → project → **Analytics** → Enable (gratis untuk paket Hobby). Kunjungan Seller Centre tidak dihitung.
