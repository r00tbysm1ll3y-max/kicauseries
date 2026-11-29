import { createReadStream, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';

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
  /**
   * Baca file untuk disajikan di /uploads/<nama> (penyimpanan lokal & Blob private).
   * Tidak ada = file punya URL publik sendiri.
   */
  open?(name: string): Promise<{ stream: Readable; contentType: string } | null>;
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

  async open(name: string) {
    const file = join(this.dir, name);
    if (!SAFE_NAME.test(name) || !existsSync(file)) return null;
    return { stream: createReadStream(file) as Readable, contentType: EXT_MIME[name.split('.').pop() ?? ''] ?? 'application/octet-stream' };
  }
}

/**
 * Cara masuk ke Vercel Blob:
 * - token   → BLOB_READ_WRITE_TOKEN (cara lama)
 * - storeId → <AWALAN>_STORE_ID + token OIDC Vercel per permintaan (cara baru saat Blob di-connect ke project)
 */
export type BlobAuth = { token: string } | { storeId: string; oidcToken: () => string | undefined };

/**
 * Vercel Blob. Foto disimpan di folder "produk/".
 * - Store PUBLIC  → URL langsung dari Blob (paling cepat)
 * - Store PRIVATE → disimpan privat, disajikan lewat /uploads/<nama> oleh server web
 * Jenis store dideteksi otomatis (atau dipaksa lewat BLOB_ACCESS=public|private).
 */
export class VercelBlobFileStorage implements FileStorage {
  readonly kind = 'vercel-blob' as const;
  private readonly auth: BlobAuth;
  private access: 'public' | 'private' | null;
  constructor(auth: BlobAuth | string, access?: string) {
    this.auth = typeof auth === 'string' ? { token: auth } : auth;
    this.access = access === 'public' || access === 'private' ? access : null;
  }

  /** Opsi kredensial untuk SDK Blob */
  private creds(): { token: string } | { storeId: string; oidcToken?: string } {
    if ('token' in this.auth) return { token: this.auth.token };
    const oidcToken = this.auth.oidcToken();
    return oidcToken ? { storeId: this.auth.storeId, oidcToken } : { storeId: this.auth.storeId };
  }

  async save(name: string, data: Buffer, contentType: string) {
    if (!SAFE_NAME.test(name)) throw new Error('Nama file tidak valid.');
    const { put } = await import('@vercel/blob');
    // nama file sudah unik → tanpa akhiran acak
    const opts = { ...this.creds(), contentType, addRandomSuffix: false, cacheControlMaxAge: 31536000 };
    if (this.access !== 'private') {
      try {
        const blob = await put(`produk/${name}`, data, { ...opts, access: 'public' });
        this.access = 'public';
        return blob.url;
      } catch (publicErr) {
        if (this.access === 'public') throw publicErr; // store sudah terbukti public → error lain
        // Kemungkinan store private (menolak akses public) → coba mode private
        try {
          await put(`produk/${name}`, data, { ...opts, access: 'private' });
        } catch {
          throw publicErr;
        }
        this.access = 'private';
        return `/uploads/${name}`;
      }
    }
    await put(`produk/${name}`, data, { ...opts, access: 'private' });
    return `/uploads/${name}`;
  }

  async open(name: string) {
    if (!SAFE_NAME.test(name)) return null;
    const { get } = await import('@vercel/blob');
    const r = await get(`produk/${name}`, { access: 'private', ...this.creds() });
    if (!r || r.statusCode !== 200) return null;
    return { stream: Readable.fromWeb(r.stream as unknown as WebReadableStream), contentType: r.blob.contentType };
  }
}

/** Dipakai di Vercel bila belum ada Blob: disk Vercel hanya-baca, jadi beri pesan jelas */
export class UnavailableFileStorage implements FileStorage {
  readonly kind = 'local' as const;
  private readonly reason: string;
  constructor(reason: string) {
    this.reason = reason;
  }
  async save(): Promise<string> {
    throw new Error(this.reason);
  }
  async open() {
    return null;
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
