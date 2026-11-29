# Integrasi Jubelio

Web sudah disiapkan agar tersambung ke Jubelio **tanpa mengubah cara tambah / ubah / hapus produk**.
Selama belum diaktifkan, semuanya berjalan seperti biasa (produk dikelola manual di Seller Centre).

## Cara kerja setelah aktif

| Arah | Kapan | Apa yang terjadi |
|---|---|---|
| Jubelio → Web | Otomatis tiap `JUBELIO_SYNC_MINUTES` (default 30 menit), atau tombol **Sinkron sekarang** di Seller Centre → Pengaturan | Produk baru muncul, harga & stok diperbarui, produk yang dihapus / nonaktif di Jubelio disembunyikan |
| Web → Jubelio | Saat admin klik **Deal — Proses Pesanan** (status *Diproses*) | Pesanan dikirim ke Jubelio sebagai pesanan penjualan, sehingga stok di semua marketplace ikut berkurang |

## Data yang diambil dari Jubelio

Setiap produk Jubelio (item group) diubah menjadi produk web dengan aturan berikut.

### Data yang dikelola Jubelio (selalu ditimpa saat sinkron)

| Field di web | Dari Jubelio | Keterangan |
|---|---|---|
| ID Jubelio (`externalIds.jubelio`) | ID item group | Kunci utama pencocokan |
| Nama produk | Nama item group | |
| SKU induk | Kode barang induk | Dipakai bila produk punya beberapa varian |
| Varian: nama | Nilai variasi (mis. "Merah - L") atau nama item | Awalan nama produk otomatis dibuang |
| Varian: SKU | Kode barang (item code) per varian | **Wajib unik** |
| Varian: harga | Harga jual per varian | Harga produk = varian termurah |
| Varian: stok | Stok tersedia per varian | Stok produk = total semua varian |
| Varian: ID | ID item per varian | Dipakai saat mengirim pesanan |
| Barcode | Barcode varian | Opsional |
| Status aktif | Status aktif produk | Nonaktif → produk disembunyikan di web |
| Berat kirim | Berat (gram) | Opsional |

### Data yang dipertahankan dari web (tidak ditimpa)

| Field | Aturan |
|---|---|
| Kategori toko | Produk baru: ditebak otomatis dari nama/kategori Jubelio. Produk lama: tidak diubah |
| Foto | Foto web tetap dipakai. Foto Jubelio hanya dipakai bila produk belum punya foto |
| Deskripsi | Deskripsi web tetap dipakai. Deskripsi Jubelio hanya dipakai bila kosong |
| Label, ulasan, rating, jumlah terjual, flash sale, link Tokopedia | Selalu dari web |
| Disembunyikan manual | Produk yang diarsipkan admin tetap tersembunyi |

## Pencocokan produk yang sudah ada (supaya tidak dobel)

Saat sinkron pertama, produk Jubelio dicocokkan ke produk web dengan urutan:

1. **ID Jubelio** yang sudah tersimpan (sinkron berikutnya).
2. **SKU** — SKU induk atau SKU varian yang sama persis (huruf besar/kecil diabaikan).
3. Tidak ketemu → dibuat sebagai produk baru (ID `jb-<id Jubelio>`).

**Yang bisa disiapkan dari sekarang:** isi kolom **SKU** (dan SKU per varian) di Seller Centre → Produk & Stok → Edit,
sama persis dengan kode barang di Jubelio. Produk itu nanti otomatis tersambung, dan foto/deskripsi/kategori yang sudah
dirapikan di web tidak hilang. Produk yang tidak diberi SKU tetap ada di web sebagai produk manual.

## Perilaku Seller Centre untuk produk dari Jubelio

- Ada tanda **Jubelio** di daftar produk.
- Nama, SKU, harga, stok & varian **tidak bisa diedit di web** (ubah di Jubelio). Foto, kategori, deskripsi & label tetap bisa.
- Produk manual (belum dari Jubelio) tetap bisa ditambah / diubah / dihapus seperti biasa.

## Cara mengaktifkan

1. Pastikan akun Jubelio punya akses API.
2. Di folder web, salin `.env.example` menjadi `.env`, lalu isi:
   ```
   JUBELIO_EMAIL=email-akun-jubelio
   JUBELIO_PASSWORD=password-akun-jubelio
   # opsional:
   JUBELIO_SYNC_MINUTES=30
   JUBELIO_PUSH_ORDERS=true
   JUBELIO_LOCATION_ID=
   ```
3. Jalankan ulang server (`npm start`, atau `npm run dev` saat pengembangan).
4. Buka Seller Centre → Pengaturan → **Integrasi Jubelio**, lalu klik **Sinkron sekarang** dan periksa hasilnya.

> File `.env` berisi rahasia. Jangan dibagikan dan jangan di-commit (sudah masuk `.gitignore`).

## Untuk developer: yang perlu dicocokkan dengan dokumentasi resmi Jubelio

Semua bagian yang spesifik Jubelio ada di **`server/integrations/jubelio.ts`** dan ditandai `VERIFY`:

| Bagian | Asumsi sekarang |
|---|---|
| Login | `POST {JUBELIO_API_URL}/login` body `{ email, password }` → `{ token }` |
| Header otorisasi | `Authorization: <token>` |
| Daftar produk | `GET /inventory/items/?page=N&pageSize=100` → `{ data: [...], totalCount }` |
| Nama field produk & varian | Daftar `JUBELIO_FIELDS` (setiap field mencoba beberapa nama) |
| Kirim pesanan | `POST /sales/orders/` dengan payload di `pushOrderToJubelio` |

Cara menguji pemetaan **tanpa** mengaktifkan koneksi: Seller Centre → Pengaturan → Integrasi Jubelio →
**Uji pemetaan data**, tempel contoh respons mentah dari dokumentasi / API Jubelio, klik **Lihat hasil (tidak disimpan)**.

Mesin sinkronisasi (`server/integrations/sync.ts`), database, tampilan toko dan Seller Centre **tidak perlu diubah**.
