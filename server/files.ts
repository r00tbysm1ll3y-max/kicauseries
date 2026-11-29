import { createReadStream, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ReadStream } from 'node:fs';

/**
 * Penyimpanan foto produk. Ada dua implementasi:
 * - LocalFileStorage      → folder data/uploads (development / VPS), disajikan di /uploads/<nama>
 * - VercelBlobFileStorage → Vercel Blob (online / Vercel), URL publik dari Blob
 * - SupabaseFileStorage   → Supabase Storage (alternatif)
 */
export interface FileStorage {
  readonly kind: 'local' | 'supabase' | 'vercel-blob';
  /** Simpan file, kembalikan URL yang bisa dipakai di <img src> */
  save(name: string, data: Buffer, contentType: string): Promise<string>;
  /** Khusus penyimpanan lokal: baca file untuk /uploads/<nama> */
  openLocal?(name: string): { stream: ReadStream; contentType: string } | null;
}

export const EXT_MIME: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const SAFE_NAME = /^[a-z0-9-]+\.(jpg|png|webp)$/;

export class LocalFileStorage implements FileStorage {
  readonly kind = 'local' as const;
  private readonly dir: string;
  constructor(dir: string) {
    this.dir = dir;
  }

  async save(name: string, data: Buffer) {
    if (!SAFE_NAME.test(name)) throw new Error('Nama file tidak valid.');
    mkdirSync(this.dir, { recursive: true });
    writeFileSync(join(this.dir, name), data);
    return `/uploads/${name}`;
  }

  openLocal(name: string) {
    const file = join(this.dir, name);
    if (!SAFE_NAME.test(name) || !existsSync(file)) return null;
    return { stream: createReadStream(file), contentType: EXT_MIME[name.split('.').pop() ?? ''] ?? 'application/octet-stream' };
  }
}

/**
 * Vercel Blob. Token dibaca dari BLOB_READ_WRITE_TOKEN (otomatis terisi bila Blob store
 * di-connect ke project di dashboard Vercel). Foto disimpan publik di folder "produk/".
 */
export class VercelBlobFileStorage implements FileStorage {
  readonly kind = 'vercel-blob' as const;
  private readonly token: string;
  constructor(token: string) {
    this.token = token;
  }

  async save(name: string, data: Buffer, contentType: string) {
    if (!SAFE_NAME.test(name)) throw new Error('Nama file tidak valid.');
    const { put } = await import('@vercel/blob');
    const blob = await put(`produk/${name}`, data, {
      access: 'public',
      token: this.token,
      contentType,
      addRandomSuffix: false, // nama file sudah unik
      cacheControlMaxAge: 31536000,
    });
    return blob.url;
  }
}

export class SupabaseFileStorage implements FileStorage {
  readonly kind = 'supabase' as const;
  private bucketReady: Promise<void> | null = null;
  private readonly url: string;
  private readonly key: string;
  private readonly bucket: string;

  constructor(url: string, key: string, bucket: string) {
    this.url = url;
    this.key = key;
    this.bucket = bucket;
  }

  private headers(extra: Record<string, string> = {}) {
    // Kunci baru Supabase (sb_secret_…) cukup di header apikey; kunci lama (JWT service_role) juga di Authorization
    const h: Record<string, string> = { apikey: this.key, ...extra };
    if (!this.key.startsWith('sb_')) h.Authorization = `Bearer ${this.key}`;
    return h;
  }

  /** Buat bucket publik bila belum ada (sekali per server) */
  private ensureBucket() {
    this.bucketReady ??= (async () => {
      const res = await fetch(`${this.url}/storage/v1/bucket/${this.bucket}`, { headers: this.headers() });
      if (res.ok) return;
      const create = await fetch(`${this.url}/storage/v1/bucket`, {
        method: 'POST',
        headers: this.headers({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ id: this.bucket, name: this.bucket, public: true }),
      });
      if (!create.ok && create.status !== 409) {
        this.bucketReady = null;
        throw new Error(`Gagal membuat bucket Supabase "${this.bucket}" (${create.status}): ${(await create.text()).slice(0, 200)}`);
      }
    })();
    return this.bucketReady;
  }

  async save(name: string, data: Buffer, contentType: string) {
    if (!SAFE_NAME.test(name)) throw new Error('Nama file tidak valid.');
    await this.ensureBucket();
    const res = await fetch(`${this.url}/storage/v1/object/${this.bucket}/${name}`, {
      method: 'POST',
      headers: this.headers({ 'Content-Type': contentType, 'x-upsert': 'true', 'cache-control': 'max-age=31536000' }),
      body: new Uint8Array(data),
    });
    if (!res.ok) throw new Error(`Upload ke Supabase gagal (${res.status}): ${(await res.text()).slice(0, 200)}`);
    return `${this.url}/storage/v1/object/public/${this.bucket}/${name}`;
  }
}
