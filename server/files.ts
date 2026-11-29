import { createReadStream, existsSync, mkdirSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import type { IncomingMessage } from 'node:http';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';

/**
 * Penyimpanan foto & video produk:
 * - LocalFileStorage      → folder data/uploads (development / VPS), disajikan di /uploads/<nama>
 * - VercelBlobFileStorage → Vercel Blob (online / Vercel)
 * - SupabaseFileStorage   → Supabase Storage (alternatif)
 */
export interface StoredFile {
  name: string;
  size: number;
  /** ms sejak epoch */
  uploadedAt: number;
}

export interface OpenedFile {
  stream: Readable;
  contentType: string;
  /** Ukuran file utuh (bila diketahui) */
  size?: number;
  /** Bagian yang dikirim (untuk permintaan Range, mis. memutar video) */
  range?: { start: number; end: number };
}

export interface FileStorage {
  readonly kind: 'local' | 'supabase' | 'vercel-blob';
  /** Simpan file, kembalikan URL yang bisa dipakai di <img>/<video> */
  save(name: string, data: Buffer, contentType: string): Promise<string>;
  /**
   * Baca file untuk disajikan di /uploads/<nama> (penyimpanan lokal & Blob private).
   * Tidak ada = file punya URL publik sendiri.
   */
  open?(name: string, range?: { start: number; end?: number }): Promise<OpenedFile | null>;
  /** URL sementara untuk dialihkan (dipakai untuk video di Blob private agar bisa di-seek & di-cache CDN) */
  redirectUrl?(name: string): Promise<string | null>;
  /** Hapus file (diam saja bila sudah tidak ada) */
  delete?(name: string): Promise<void>;
  /** Semua file produk yang tersimpan */
  list?(): Promise<StoredFile[]>;
  /** Blob: layani permintaan URL upload langsung dari browser (untuk video besar) */
  presignedUpload?(event: unknown, req: IncomingMessage): Promise<unknown>;
  /** Blob: akses store (public / private) — dibutuhkan browser saat upload langsung */
  accessMode?(): Promise<'public' | 'private'>;
  /** URL untuk file yang diunggah langsung oleh browser (null bila file tidak ada) */
  urlFor?(name: string): Promise<string | null>;
}

export const EXT_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  mp4: 'video/mp4',
  webm: 'video/webm',
};
export const VIDEO_TYPES = ['video/mp4', 'video/webm'];
/** Batas ukuran video setelah dikompres */
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
export const SAFE_NAME = /^[a-z0-9-]+\.(jpg|png|webp|mp4|webm)$/;
export const isVideoName = (name: string) => /\.(mp4|webm)$/.test(name);
const mimeOf = (name: string) => EXT_MIME[name.split('.').pop() ?? ''] ?? 'application/octet-stream';

/**
 * Nama file milik penyimpanan kita dari sebuah URL foto/video produk, atau null bila bukan
 * (mis. foto katalog bawaan /products/123.jpg atau link luar).
 */
export const fileNameFromUrl = (url: string | undefined | null): string | null => {
  if (!url) return null;
  const m =
    /^\/uploads\/([^/?#]+)$/.exec(url) ??
    /^https:\/\/[a-z0-9]+\.(?:public|private)\.blob\.vercel-storage\.com\/produk\/([^/?#]+)$/.exec(url) ??
    /\/storage\/v1\/object\/public\/[^/]+\/([^/?#]+)$/.exec(url);
  return m && SAFE_NAME.test(m[1]) ? m[1] : null;
};

/* ───────────── Lokal (development / VPS) ───────────── */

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

  async open(name: string, range?: { start: number; end?: number }) {
    const file = join(this.dir, name);
    if (!SAFE_NAME.test(name) || !existsSync(file)) return null;
    const size = statSync(file).size;
    if (range && size > 0) {
      const start = Math.min(range.start, size - 1);
      const end = Math.min(range.end ?? size - 1, size - 1);
      return { stream: createReadStream(file, { start, end }) as Readable, contentType: mimeOf(name), size, range: { start, end } };
    }
    return { stream: createReadStream(file) as Readable, contentType: mimeOf(name), size };
  }

  async delete(name: string) {
    if (!SAFE_NAME.test(name)) return;
    const file = join(this.dir, name);
    if (existsSync(file)) unlinkSync(file);
  }

  async list() {
    if (!existsSync(this.dir)) return [];
    return readdirSync(this.dir)
      .filter((n) => SAFE_NAME.test(n))
      .map((name) => {
        const s = statSync(join(this.dir, name));
        return { name, size: s.size, uploadedAt: s.mtimeMs };
      });
  }
}

/* ───────────── Vercel Blob ───────────── */

/**
 * Cara masuk ke Vercel Blob:
 * - token   → BLOB_READ_WRITE_TOKEN (cara lama)
 * - storeId → <AWALAN>_STORE_ID + token OIDC Vercel per permintaan (cara baru saat Blob di-connect ke project)
 */
export type BlobAuth = { token: string } | { storeId: string; oidcToken: () => string | undefined };

/**
 * Vercel Blob. File disimpan di folder "produk/".
 * - Store PUBLIC  → URL langsung dari Blob (paling cepat)
 * - Store PRIVATE → foto disajikan lewat /uploads/<nama>; video dialihkan ke URL bertanda tangan
 * Jenis store dideteksi otomatis (atau dipaksa lewat BLOB_ACCESS=public|private).
 */
export class VercelBlobFileStorage implements FileStorage {
  readonly kind = 'vercel-blob' as const;
  private readonly auth: BlobAuth;
  private access: 'public' | 'private' | null;
  private readonly webhookPublicKey: string | undefined;
  /** URL bertanda tangan untuk video private, disimpan sementara agar tidak minta token tiap kali */
  private readonly signed = new Map<string, { url: string; until: number }>();

  constructor(auth: BlobAuth | string, access?: string, webhookPublicKey?: string) {
    this.auth = typeof auth === 'string' ? { token: auth } : auth;
    this.access = access === 'public' || access === 'private' ? access : null;
    this.webhookPublicKey = webhookPublicKey;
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
    return { stream: Readable.fromWeb(r.stream as unknown as WebReadableStream), contentType: r.blob.contentType, size: r.blob.size };
  }

  async redirectUrl(name: string) {
    if (!SAFE_NAME.test(name)) return null;
    const cached = this.signed.get(name);
    if (cached && cached.until - Date.now() > 2 * 3600_000) return cached.url;
    const { issueSignedToken, presignUrl } = await import('@vercel/blob');
    const pathname = `produk/${name}`;
    const until = Date.now() + 24 * 3600_000;
    const token = await issueSignedToken({ ...this.creds(), pathname, operations: ['get', 'head'], validUntil: until });
    const { presignedUrl } = await presignUrl(token, { operation: 'get', pathname, access: 'private' });
    this.signed.set(name, { url: presignedUrl, until });
    return presignedUrl;
  }

  async delete(name: string) {
    if (!SAFE_NAME.test(name)) return;
    const { del } = await import('@vercel/blob');
    await del(`produk/${name}`, this.creds());
    this.signed.delete(name);
  }

  async list() {
    const { list } = await import('@vercel/blob');
    const out: StoredFile[] = [];
    let cursor: string | undefined;
    do {
      const r = await list({ ...this.creds(), prefix: 'produk/', limit: 1000, cursor });
      for (const b of r.blobs) {
        const name = b.pathname.slice('produk/'.length);
        if (SAFE_NAME.test(name)) out.push({ name, size: b.size, uploadedAt: new Date(b.uploadedAt).getTime() });
        // Kenali jenis store dari URL file yang sudah ada
        this.access ??= b.url.includes('.private.blob.') ? 'private' : 'public';
      }
      cursor = r.hasMore ? r.cursor : undefined;
    } while (cursor);
    return out;
  }

  async accessMode() {
    if (this.access) return this.access;
    const { put, del } = await import('@vercel/blob');
    await this.list(); // bila sudah ada file, jenis store langsung diketahui
    if (this.access) return this.access;
    // Store masih kosong → coba simpan file kecil sebagai public
    const probe = 'produk/cek-akses.txt';
    try {
      await put(probe, 'ok', { ...this.creds(), access: 'public', addRandomSuffix: false, allowOverwrite: true });
      this.access = 'public';
    } catch {
      await put(probe, 'ok', { ...this.creds(), access: 'private', addRandomSuffix: false, allowOverwrite: true });
      this.access = 'private';
    }
    await del(probe, this.creds()).catch(() => undefined);
    return this.access;
  }

  async presignedUpload(event: unknown, req: IncomingMessage) {
    const { handleUploadPresigned } = await import('@vercel/blob/client');
    const { issueSignedToken } = await import('@vercel/blob');
    return handleUploadPresigned({
      body: event as Parameters<typeof handleUploadPresigned>[0]['body'],
      request: req,
      // Kunci webhook hanya dipakai untuk callback "upload selesai" (tidak kita pakai), tapi wajib ada
      webhookPublicKey: this.webhookPublicKey || 'tidak-dipakai',
      getSignedToken: async (pathname) => {
        const name = pathname.startsWith('produk/') ? pathname.slice('produk/'.length) : '';
        if (!SAFE_NAME.test(name) || !isVideoName(name)) throw new Error('Nama file video tidak valid.');
        const validUntil = Date.now() + 30 * 60_000;
        const token = await issueSignedToken({
          ...this.creds(),
          pathname,
          operations: ['put'],
          validUntil,
          maximumSizeInBytes: MAX_VIDEO_BYTES,
          allowedContentTypes: VIDEO_TYPES,
        });
        return {
          token,
          urlOptions: {
            addRandomSuffix: false,
            cacheControlMaxAge: 31536000,
            maximumSizeInBytes: MAX_VIDEO_BYTES,
            allowedContentTypes: VIDEO_TYPES,
          },
        };
      },
    });
  }

  async urlFor(name: string) {
    if (!SAFE_NAME.test(name)) return null;
    const { head } = await import('@vercel/blob');
    try {
      const h = await head(`produk/${name}`, this.creds());
      this.access ??= h.url.includes('.private.blob.') ? 'private' : 'public';
      return this.access === 'private' ? `/uploads/${name}` : h.url;
    } catch {
      return null;
    }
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

/* ───────────── Supabase Storage (alternatif) ───────────── */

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

  async delete(name: string) {
    if (!SAFE_NAME.test(name)) return;
    const res = await fetch(`${this.url}/storage/v1/object/${this.bucket}`, {
      method: 'DELETE',
      headers: this.headers({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ prefixes: [name] }),
    });
    if (!res.ok && res.status !== 404) throw new Error(`Hapus file Supabase gagal (${res.status})`);
  }
}
