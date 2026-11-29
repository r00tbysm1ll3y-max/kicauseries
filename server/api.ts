import type { IncomingMessage, ServerResponse } from 'node:http';
import { DEFAULT_SETTINGS, INITIAL_ORDERS, PRODUCTS as INITIAL_PRODUCTS, VOUCHERS as INITIAL_VOUCHERS } from '../src/data/catalog.ts';
import { evaluateVoucher, isVoucherUsable, nowLabel, soldLabelFor, genId } from '../src/lib/utils.ts';
import {
  COMMITTED_STATUSES,
  ORDER_STATUSES,
  type AdminStateData,
  type BackupData,
  type CheckoutPayload,
  type ManualOrderPayload,
  type OrderItem,
  type OrderPatch,
  type Product,
  type ProductReview,
  type PublicStoreData,
  type StoreOrder,
  type StoreSettings,
  type Voucher,
} from '../src/types/shop.ts';
import { normalizeProduct, productIdFromPath, productMedia, variantPrice, variantSku } from '../src/lib/product.ts';
import type { Store } from './store/store.ts';
import type { Runtime } from './runtime.ts';
import { fileNameFromUrl, isVideoName, MAX_VIDEO_BYTES, SAFE_NAME } from './files.ts';
import { renderHomePage, renderProductPage, renderRobots, renderSitemap, siteOrigin } from './pages.ts';
import {
  getJubelioStatus,
  importJubelioSample,
  pushOrderToJubelio,
  runJubelioSync,
  startJubelioScheduler,
} from './integrations/jubelio.ts';

const IMAGE_TYPES: Record<string, { ext: string; magic: (b: Buffer) => boolean }> = {
  'image/jpeg': { ext: 'jpg', magic: (b) => b[0] === 0xff && b[1] === 0xd8 },
  'image/png': { ext: 'png', magic: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  'image/webp': { ext: 'webp', magic: (b) => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' },
};

const SESSION_COOKIE = 'ks_session';
const SESSION_TTL = 7 * 24 * 3600 * 1000;
const MAX_BODY = 10 * 1024 * 1024;
/** Berjalan di Vercel (serverless): tidak ada proses latar belakang yang hidup terus */
const SERVERLESS = Boolean(process.env.VERCEL);

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/* ───────────── helpers ───────────── */

const send = (res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(body));
};

/** Baca isi permintaan mentah (biner), mis. video untuk penyimpanan lokal */
const readRaw = (req: IncomingMessage, limit: number): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > limit) {
        reject(new HttpError(413, `File terlalu besar (maks. ${Math.round(limit / 1024 / 1024)} MB).`));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });

/** Video MP4 (kotak "ftyp") atau WebM (EBML) */
const isVideoBuffer = (b: Buffer) => b.subarray(4, 8).toString() === 'ftyp' || (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3);

/** Bot pratinjau link / mesin pencari (tidak menjalankan JavaScript, butuh tag meta di HTML) */
const BOT_UA =
  /bot|crawl|spider|slurp|facebookexternalhit|facebookcatalog|whatsapp|telegram|twitter|discord|slack|linkedin|pinterest|embedly|vkshare|skypeuripreview|preview|line\/|kakao|google-|bingpreview|applebot|yandex|baidu|duckduck/i;

const readBody = (req: IncomingMessage): Promise<unknown> =>
  new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new HttpError(413, 'Data terlalu besar.'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        const data: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        // Semua endpoint menerima objek JSON (bukan null / angka / array)
        if (data === null || typeof data !== 'object' || Array.isArray(data)) throw new Error('bukan objek');
        resolve(data);
      } catch {
        reject(new HttpError(400, 'Format JSON tidak valid.'));
      }
    });
    req.on('error', reject);
  });

const parseCookies = (req: IncomingMessage): Record<string, string> =>
  Object.fromEntries(
    (req.headers.cookie ?? '')
      .split(';')
      .map((c) => c.trim().split('='))
      .filter((p) => p.length === 2)
      .map(([k, v]) => [k, decodeURIComponent(v)])
  );

const isHttps = (req: IncomingMessage) =>
  req.headers['x-forwarded-proto'] === 'https' || Boolean((req.socket as { encrypted?: boolean }).encrypted);

const clientIp = (req: IncomingMessage) =>
  (String(req.headers['x-forwarded-for'] ?? '').split(',')[0] || req.socket.remoteAddress || 'unknown').trim();

const str = (v: unknown, max: number, field: string, required = true): string => {
  const s = typeof v === 'string' ? v.trim() : '';
  if (required && !s) throw new HttpError(400, `${field} wajib diisi.`);
  if (s.length > max) throw new HttpError(400, `${field} terlalu panjang (maks. ${max} karakter).`);
  return s;
};

const int = (v: unknown, min: number, max: number, field: string): number => {
  const n = Number(v);
  if (!Number.isFinite(n) || Math.round(n) !== n || n < min || n > max) throw new HttpError(400, `${field} tidak valid.`);
  return n;
};

/** Rate limit sederhana di memori (per instance server): maks `limit` hit per `windowMs` */
const buckets = new Map<string, { count: number; reset: number }>();
const rateLimit = (key: string, limit: number, windowMs: number) => {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset < now) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    if (buckets.size > 5000) for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k);
    return;
  }
  b.count += 1;
  if (b.count > limit) throw new HttpError(429, `Terlalu banyak permintaan. Coba lagi dalam ${Math.ceil((b.reset - now) / 1000)} detik.`);
};

/**
 * Potong (-1) / kembalikan (+1) stok sesuai item pesanan, termasuk stok per varian.
 * Mengembalikan item dengan `stockTaken` = jumlah yang benar-benar dipotong (stok tidak bisa di bawah 0),
 * sehingga saat dibatalkan stok dikembalikan persis sebanyak itu — tidak lebih.
 */
const applyStock = async (db: Store, items: OrderItem[], direction: 1 | -1): Promise<OrderItem[]> => {
  const out: OrderItem[] = [];
  for (const i of items) {
    if (i.isCustom || !i.productId) {
      out.push(i);
      continue;
    }
    const p = await db.getProduct(i.productId);
    if (!p) {
      out.push(direction === -1 ? { ...i, stockTaken: 0 } : { ...i, stockTaken: undefined });
      continue;
    }
    const amount = direction === -1 ? i.quantity : (i.stockTaken ?? i.quantity);
    const delta = direction * amount;
    const soldCount = Math.max(0, p.soldCount - direction * i.quantity);
    const hasVariantStock = p.variantOptions?.some((v) => v.name === i.variant && typeof v.stock === 'number');
    const next: Product = normalizeProduct(
      hasVariantStock
        ? {
            ...p,
            variantOptions: p.variantOptions!.map((v) =>
              v.name === i.variant && typeof v.stock === 'number' ? { ...v, stock: Math.max(0, v.stock + delta) } : v
            ),
          }
        : { ...p, stock: Math.max(0, p.stock + delta) }
    );
    await db.putProduct({ ...next, soldCount, soldLabel: soldLabelFor(soldCount) });
    const counter = (x: Product) =>
      hasVariantStock ? (x.variantOptions!.find((v) => v.name === i.variant)?.stock ?? 0) : x.stock;
    out.push(direction === -1 ? { ...i, stockTaken: Math.max(0, counter(p) - counter(next)) } : { ...i, stockTaken: undefined });
  }
  return out;
};

/** Semua SKU (induk + varian) milik produk */
const skusOf = (p: Product): string[] =>
  [p.sku, ...(p.variantOptions ?? []).map((v) => v.sku)].filter((s): s is string => Boolean(s?.trim())).map((s) => s.trim().toUpperCase());

/** Pastikan SKU tidak dipakai produk lain (SKU dipakai untuk mencocokkan dengan Jubelio) */
const assertUniqueSkus = async (db: Store, p: Product) => {
  const mine = skusOf(p);
  const dup = mine.find((s, i) => mine.indexOf(s) !== i);
  if (dup) throw new HttpError(400, `SKU "${dup}" dipakai lebih dari sekali di produk ini.`);
  if (mine.length === 0) return;
  for (const other of await db.listProducts()) {
    if (other.id === p.id) continue;
    const clash = skusOf(other).find((s) => mine.includes(s));
    if (clash) throw new HttpError(409, `SKU "${clash}" sudah dipakai produk "${other.name.slice(0, 40)}".`);
  }
};

const publicData = async (db: Store): Promise<PublicStoreData> => {
  const [products, vouchers, settings] = await Promise.all([db.listProducts(), db.listVouchers(), db.getSettings()]);
  return { products: products.filter((p) => !p.isHidden), vouchers: vouchers.filter(isVoucherUsable), settings };
};

const adminData = async (db: Store): Promise<AdminStateData> => {
  const [products, vouchers, settings, orders, admin] = await Promise.all([
    db.listProducts(),
    db.listVouchers(),
    db.getSettings(),
    db.listOrders(),
    db.getAdmin(),
  ]);
  return { products, vouchers, settings, orders, adminUsername: admin.username };
};

/* ───────────── checkout ───────────── */

/** Nomor pesanan unik, mis. KS-482913 */
const newOrderId = async (db: Store) => {
  let id = '';
  do id = 'KS-' + Math.floor(100000 + Math.random() * 900000);
  while (await db.getOrder(id));
  return id;
};

const checkPhone = (raw: unknown) => {
  const phone = str(raw, 20, 'No. WhatsApp');
  if (!/^[0-9+\-\s]{9,20}$/.test(phone) || phone.replace(/\D/g, '').length < 9) throw new HttpError(400, 'Nomor WhatsApp tidak valid.');
  return phone;
};

/**
 * Pesanan custom yang dicatat admin sendiri setelah deal di WhatsApp.
 * Item custom tidak memakai stok produk, jadi tidak ada stok yang dipotong.
 */
const createManualOrder = async (store: Store, body: Partial<ManualOrderPayload>): Promise<StoreOrder> => {
  const buyerName = str(body.buyerName, 80, 'Nama pembeli');
  const buyerPhone = checkPhone(body.buyerPhone);
  const buyerAddress = str(body.buyerAddress, 400, 'Alamat', false) || '-';
  if (!Array.isArray(body.items) || body.items.length === 0) throw new HttpError(400, 'Isi minimal satu barang.');
  if (body.items.length > 20) throw new HttpError(400, 'Maksimal 20 barang per pesanan.');
  const items: OrderItem[] = body.items.map((raw, n) => ({
    name: str(raw?.name, 200, `Nama barang #${n + 1}`),
    variant: 'Custom',
    customNotes: str(raw?.detail, 1000, `Detail barang #${n + 1}`, false) || undefined,
    quantity: int(raw?.quantity, 1, 99, `Jumlah barang #${n + 1}`),
    price: int(raw?.price, 0, 1_000_000_000, `Harga barang #${n + 1}`),
    isCustom: true,
  }));
  const shippingCost = body.shippingCost === undefined || body.shippingCost === null ? 0 : int(body.shippingCost, 0, 100_000_000, 'Ongkir');
  const status = body.status === 'Menunggu Konfirmasi' ? 'Menunggu Konfirmasi' : 'Diproses';
  const subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);
  const at = nowLabel();

  return store.tx(async (db) => {
    const order: StoreOrder = {
      id: await newOrderId(db),
      createdAt: at,
      createdAtTs: Date.now(),
      buyerName,
      buyerPhone,
      buyerAddress,
      paymentMethod: str(body.paymentMethod, 40, 'Pembayaran', false) || 'Belum ditentukan',
      subtotal,
      shippingCost,
      discount: 0,
      total: subtotal + shippingCost,
      status,
      // Barang custom tidak memakai stok katalog
      stockDeducted: COMMITTED_STATUSES.includes(status),
      adminNote: str(body.adminNote, 1000, 'Catatan', false) || undefined,
      history: [
        { status: 'Menunggu Konfirmasi', at, note: 'Dicatat manual oleh admin (deal via WhatsApp)' },
        ...(status === 'Diproses' ? [{ status: 'Diproses' as const, at, note: 'Pesanan custom mulai dikerjakan' }] : []),
      ],
      items,
    };
    await db.putOrder(order);
    return order;
  });
};

const placeOrder = async (store: Store, body: Partial<CheckoutPayload>): Promise<StoreOrder> => {
  const buyerName = str(body.buyerName, 80, 'Nama penerima');
  const buyerPhone = checkPhone(body.buyerPhone);
  const buyerAddress = str(body.buyerAddress, 400, 'Alamat');
  const buyerNote = str(body.buyerNote, 200, 'Catatan', false) || undefined;
  if (!Array.isArray(body.items) || body.items.length === 0) throw new HttpError(400, 'Keranjang kosong.');
  if (body.items.length > 50) throw new HttpError(400, 'Terlalu banyak item dalam satu pesanan.');

  // Pesanan dikonfirmasi admin lewat WhatsApp: stok TIDAK dicek/dipotong di sini.
  return store.tx(async (db) => {
    const items: OrderItem[] = [];

    for (const raw of body.items!) {
      const quantity = int(raw?.quantity, 1, 99, 'Jumlah barang');
      if (raw?.custom) {
        const name = str(raw.custom.name, 200, 'Nama produk custom');
        const price = int(raw.custom.price, 300_000, 20_000_000, 'Harga custom');
        items.push({
          name,
          variant: str(raw.variant, 120, 'Varian'),
          quantity: Math.min(quantity, 10),
          price,
          isCustom: true,
          customNotes: str(raw.custom.customNotes, 500, 'Catatan custom', false) || undefined,
        });
        continue;
      }
      const product = raw?.productId ? await db.getProduct(String(raw.productId)) : undefined;
      if (!product || product.isHidden) throw new HttpError(409, 'Ada produk di keranjang yang sudah tidak tersedia.');
      const variant = product.variants.includes(String(raw.variant)) ? String(raw.variant) : product.variants[0];
      items.push({
        productId: product.id,
        name: product.name,
        variant,
        sku: variantSku(product, variant),
        quantity,
        price: variantPrice(product, variant),
      });
    }

    const subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);

    let discount = 0;
    let voucherCode: string | undefined;
    if (body.voucherCode) {
      // Voucher tidak valid → pesanan tetap diteruskan tanpa potongan (admin bisa sesuaikan di WA)
      const v = await db.getVoucher(String(body.voucherCode).toUpperCase());
      const res = v ? evaluateVoucher(v, subtotal) : null;
      if (v && res?.ok) {
        discount = res.discount;
        voucherCode = v.code;
        await db.putVoucher({ ...v, usedCount: (v.usedCount ?? 0) + 1 });
      }
    }

    const id = await newOrderId(db);
    const at = nowLabel();
    const order: StoreOrder = {
      id,
      createdAt: at,
      createdAtTs: Date.now(),
      buyerName,
      buyerPhone,
      buyerAddress,
      buyerNote,
      paymentMethod: 'Belum ditentukan',
      subtotal,
      shippingCost: 0,
      voucherCode,
      discount,
      total: Math.max(0, subtotal - discount),
      status: 'Menunggu Konfirmasi',
      stockDeducted: false,
      history: [{ status: 'Menunggu Konfirmasi', at, note: 'Pesanan dikirim pembeli via WhatsApp' }],
      items,
    };
    await db.putOrder(order);
    return order;
  });
};

/** Petunjuk singkat penyebab gagal konek database (tanpa membocorkan password / alamat) */
const dbErrorHint = (e: unknown): string => {
  const err = e as { code?: string; message?: string };
  const code = String(err?.code ?? '');
  const msg = String(err?.message ?? '');
  if (msg.includes('DATABASE_URL belum diisi'))
    return 'Belum ada database: hubungkan Neon di Vercel → Storage (atau isi DATABASE_URL), lalu Redeploy.';
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return 'Alamat database tidak ditemukan — periksa host di DATABASE_URL.';
  if (code === 'ECONNREFUSED' || code === 'ETIMEDOUT' || code === 'CONNECT_TIMEOUT')
    return 'Database tidak bisa dihubungi — periksa host/port di DATABASE_URL.';
  if (code === '28P01' || code === '28000') return 'Username atau password database salah.';
  if (code === '3D000') return 'Nama database di DATABASE_URL tidak ada.';
  if (code === 'ERR_INVALID_URL' || /Invalid URL/i.test(msg)) return 'Format DATABASE_URL tidak valid (password berisi karakter khusus?).';
  return `Coba lagi sebentar${code ? ` (kode: ${code})` : ''}.`;
};

/* ───────────── router ───────────── */

type Handler = (ctx: { req: IncomingMessage; res: ServerResponse; params: string[]; url: URL; body: () => Promise<unknown> }) => Promise<unknown> | unknown;
interface Route {
  method: string;
  pattern: RegExp;
  admin: boolean;
  handler: Handler;
}

/**
 * Buat handler API. Menerima Runtime (atau Promise-nya, agar server bisa langsung menerima
 * permintaan sementara database disiapkan).
 */
export interface ApiOptions {
  /**
   * Isi index.html hasil build (untuk halaman produk dengan pratinjau link).
   * Tidak diisi (mis. saat development dengan Vite) → halaman produk dilayani Vite seperti biasa.
   */
  indexHtml?: () => string | null;
}

export function createApi(runtime: Runtime | Promise<Runtime> | (() => Promise<Runtime>), options: ApiOptions = {}) {
  const load = typeof runtime === 'function' ? runtime : () => Promise.resolve(runtime);
  let db!: Store;
  let files!: Runtime['files'];
  // Disiapkan saat permintaan pertama; bila gagal (mis. database belum siap) dicoba lagi di permintaan berikutnya
  let initPromise: Promise<void> | null = null;
  const ensureReady = () =>
    (initPromise ??= load()
      .then((rt) => {
        db = rt.store;
        files = rt.files;
        if (!SERVERLESS) startJubelioScheduler(rt); // tidak melakukan apa-apa bila Jubelio belum dikonfigurasi
      })
      .catch((e) => {
        initPromise = null;
        throw e;
      }));
  if (typeof runtime !== 'function') void ensureReady().catch(() => undefined);

  const routes: Route[] = [];
  const on = (method: string, path: string, handler: Handler, admin = false) =>
    routes.push({ method, pattern: new RegExp('^' + path.replace(/:\w+/g, '([^/]+)') + '$'), admin, handler });

  /* ── file foto/video yang tidak dipakai lagi → dihapus dari penyimpanan ── */

  /** Nama file milik penyimpanan kita yang masih dipakai produk mana pun */
  const usedFileNames = async () =>
    new Set((await db.listProducts()).flatMap(productMedia).map(fileNameFromUrl).filter((n): n is string => Boolean(n)));

  /**
   * Hapus file dari penyimpanan bila sudah tidak dipakai produk mana pun
   * (foto yang sama bisa dipakai produk hasil "Duplikat", jadi dicek dulu).
   * Kegagalan hanya dicatat di log — tidak menggagalkan penyimpanan data.
   */
  const removeUnusedMedia = async (urls: string[]) => {
    const names = [...new Set(urls.map(fileNameFromUrl).filter((n): n is string => Boolean(n)))];
    if (!names.length || !files.delete) return 0;
    const used = await usedFileNames();
    let removed = 0;
    for (const n of names) {
      if (used.has(n)) continue;
      try {
        await files.delete(n);
        removed++;
      } catch (e) {
        console.error('[api] gagal menghapus file', n, e);
      }
    }
    return removed;
  };

  /** URL media lama yang tidak ada lagi di versi baru */
  const droppedMedia = (before: Product[] | Product | undefined | null, after: Product[] | Product | undefined | null) => {
    const list = (x: Product[] | Product | undefined | null) => (Array.isArray(x) ? x : x ? [x] : []).flatMap(productMedia);
    const now = new Set(list(after));
    return list(before).filter((u) => !now.has(u));
  };

  /** Ringkasan isi penyimpanan untuk Seller Centre */
  const storageStats = async () => {
    if (!files.list) return { kind: files.kind, supported: false as const };
    const [all, used] = await Promise.all([files.list(), usedFileNames()]);
    const unused = all.filter((f) => !used.has(f.name));
    const sum = (xs: typeof all) => xs.reduce((s, f) => s + f.size, 0);
    return {
      kind: files.kind,
      supported: true as const,
      files: all.length,
      bytes: sum(all),
      images: all.filter((f) => !isVideoName(f.name)).length,
      videos: all.filter((f) => isVideoName(f.name)).length,
      unusedFiles: unused.length,
      unusedBytes: sum(unused),
    };
  };

  /* ── publik ── */
  on('GET', '/api/store', () => publicData(db));

  on('POST', '/api/orders', async ({ req, body }) => {
    rateLimit(`order:${clientIp(req)}`, 10, 10 * 60_000);
    const order = await placeOrder(db, (await body()) as Partial<CheckoutPayload>);
    return { order };
  });

  on('POST', '/api/products/:id/reviews', async ({ req, params, body }) => {
    rateLimit(`review:${clientIp(req)}`, 5, 10 * 60_000);
    const b = (await body()) as Partial<ProductReview>;
    // Dalam transaksi (baris produk dikunci) agar tidak menimpa perubahan stok yang terjadi bersamaan
    return db.tx(async (t) => {
      const p = await t.getProduct(decodeURIComponent(params[0]));
      if (!p || p.isHidden) throw new HttpError(404, 'Produk tidak ditemukan.');
      const review: ProductReview = {
        id: genId('r'),
        author: str(b.author, 40, 'Nama', false) || 'Pembeli',
        rating: int(b.rating, 1, 5, 'Rating'),
        variant: p.variants.includes(String(b.variant)) ? String(b.variant) : p.variants[0],
        comment: str(b.comment, 500, 'Ulasan'),
        date: nowLabel(),
      };
      const n = Math.max(1, p.reviews.length);
      const updated: Product = {
        ...p,
        rating: Math.round(((p.rating * n + review.rating) / (n + 1)) * 10) / 10,
        reviews: [review, ...p.reviews],
      };
      await t.putProduct(updated);
      return { product: updated };
    });
  });

  /* ── auth admin ── */
  on('POST', '/api/admin/login', async ({ req, res, body }) => {
    rateLimit(`login:${clientIp(req)}`, 5, 60_000);
    const b = (await body()) as { username?: string; password?: string };
    if (!(await db.verifyAdmin(String(b.username ?? ''), String(b.password ?? ''))))
      throw new HttpError(401, 'Username atau password salah.');
    const token = await db.createSession(SESSION_TTL);
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE}=${token}; HttpOnly; Path=/; SameSite=Strict; Max-Age=${SESSION_TTL / 1000}${isHttps(req) ? '; Secure' : ''}`
    );
    return adminData(db);
  });

  on('POST', '/api/admin/logout', async ({ req, res }) => {
    await db.deleteSession(parseCookies(req)[SESSION_COOKIE]);
    res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0`);
    return { ok: true };
  });

  on('GET', '/api/admin/state', () => adminData(db), true);

  on('POST', '/api/admin/account', async ({ body }) => {
    const b = (await body()) as { currentPassword?: string; username?: string; newPassword?: string };
    const admin = await db.getAdmin();
    if (!(await db.verifyAdmin(admin.username, String(b.currentPassword ?? '')))) throw new HttpError(400, 'Password saat ini salah.');
    const username = str(b.username, 40, 'Username');
    const newPassword = String(b.newPassword ?? '');
    if (newPassword) {
      if (newPassword.length < 8) throw new HttpError(400, 'Password baru minimal 8 karakter.');
      await db.setAdmin(username, newPassword);
    } else await db.setAdminUsername(username);
    return { ok: true, adminUsername: username };
  }, true);

  /* ── produk ── */
  on('PUT', '/api/admin/products/:id', async ({ params, body }) => {
    const raw = (await body()) as Product;
    if (raw.id !== decodeURIComponent(params[0])) throw new HttpError(400, 'ID produk tidak cocok.');
    str(raw.name, 200, 'Nama produk');
    for (const v of raw.variantOptions ?? []) {
      if (v.price !== undefined) int(v.price, 0, 1_000_000_000, `Harga varian ${v.name}`);
      if (v.stock !== undefined) int(v.stock, 0, 1_000_000, `Stok varian ${v.name}`);
    }
    const p = normalizeProduct({ ...raw, source: raw.source ?? 'manual' });
    int(p.price, 0, 1_000_000_000, 'Harga');
    int(p.stock, 0, 1_000_000, 'Stok');
    await assertUniqueSkus(db, p);
    const before = await db.getProduct(p.id);
    await db.putProduct(p);
    // Foto/video yang diganti atau dihapus dari produk → hapus juga dari penyimpanan
    await removeUnusedMedia(droppedMedia(before, p));
    return { product: await db.getProduct(p.id) };
  }, true);

  on('PATCH', '/api/admin/products/:id', async ({ params, body }) => {
    const p = await db.getProduct(decodeURIComponent(params[0]));
    if (!p) throw new HttpError(404, 'Produk tidak ditemukan.');
    const patch = (await body()) as Partial<Product>;
    delete patch.id;
    if (patch.price !== undefined) int(patch.price, 0, 1_000_000_000, 'Harga');
    if (patch.stock !== undefined) int(patch.stock, 0, 1_000_000, 'Stok');
    const updated = normalizeProduct({ ...p, ...patch });
    if (patch.sku !== undefined || patch.variantOptions !== undefined) await assertUniqueSkus(db, updated);
    await db.putProduct(updated);
    await removeUnusedMedia(droppedMedia(p, updated));
    return { product: updated };
  }, true);

  on('DELETE', '/api/admin/products/:id', async ({ params }) => {
    const id = decodeURIComponent(params[0]);
    const before = await db.getProduct(id);
    await db.deleteProduct(id);
    // Produk dihapus → foto & videonya ikut dihapus dari penyimpanan
    const removedFiles = await removeUnusedMedia(productMedia(before));
    return { ok: true, removedFiles };
  }, true);

  /* ── penyimpanan foto & video ── */
  on('GET', '/api/admin/storage', () => storageStats(), true);

  // Form produk dibatalkan → foto/video yang sempat diunggah dihapus (hanya bila tidak dipakai produk mana pun)
  on('POST', '/api/admin/storage/discard', async ({ body }) => {
    const { urls } = (await body()) as { urls?: unknown };
    if (!Array.isArray(urls)) throw new HttpError(400, 'Daftar file tidak valid.');
    return { removed: await removeUnusedMedia(urls.filter((u): u is string => typeof u === 'string').slice(0, 50)) };
  }, true);

  on('POST', '/api/admin/storage/cleanup', async () => {
    if (!files.list || !files.delete) throw new HttpError(400, 'Penyimpanan ini tidak mendukung pembersihan otomatis.');
    const [all, used] = await Promise.all([files.list(), usedFileNames()]);
    // File yang baru diunggah (mis. form produk masih terbuka) tidak ikut dihapus
    const cutoff = Date.now() - 3600_000;
    const unused = all.filter((f) => !used.has(f.name) && f.uploadedAt < cutoff);
    let removed = 0;
    let freed = 0;
    for (const f of unused) {
      try {
        await files.delete(f.name);
        removed++;
        freed += f.size;
      } catch (e) {
        console.error('[api] gagal menghapus file', f.name, e);
      }
    }
    return { removed, freedBytes: freed, stats: await storageStats() };
  }, true);

  on('DELETE', '/api/admin/products/:id/reviews/:rid', async ({ params }) => {
    const p = await db.getProduct(decodeURIComponent(params[0]));
    if (!p) throw new HttpError(404, 'Produk tidak ditemukan.');
    const updated = { ...p, reviews: p.reviews.filter((r) => r.id !== decodeURIComponent(params[1])) };
    await db.putProduct(updated);
    return { product: updated };
  }, true);

  on('PUT', '/api/admin/products/:id/reviews/:rid/reply', async ({ params, body }) => {
    const p = await db.getProduct(decodeURIComponent(params[0]));
    if (!p) throw new HttpError(404, 'Produk tidak ditemukan.');
    const reply = str(((await body()) as { reply?: string }).reply, 500, 'Balasan', false);
    const updated = {
      ...p,
      reviews: p.reviews.map((r) => (r.id === decodeURIComponent(params[1]) ? { ...r, sellerReply: reply || undefined } : r)),
    };
    await db.putProduct(updated);
    return { product: updated };
  }, true);

  /* ── pesanan ── */
  on('PATCH', '/api/admin/orders/:id', async ({ params, body }) => {
    const b = (await body()) as OrderPatch;
    let becameCommitted = false;
    const result = await db.tx(async (t) => {
      const o = await t.getOrder(decodeURIComponent(params[0]));
      if (!o) throw new HttpError(404, 'Pesanan tidak ditemukan.');
      let next: StoreOrder = { ...o };
      if ('courier' in b) next.courier = str(b.courier, 60, 'Kurir', false) || undefined;
      if ('resi' in b) next.resi = str(b.resi, 60, 'Resi', false) || undefined;
      if ('adminNote' in b) next.adminNote = str(b.adminNote, 1000, 'Catatan', false) || undefined;
      if ('paymentMethod' in b) next.paymentMethod = str(b.paymentMethod, 40, 'Pembayaran', false) || 'Belum ditentukan';
      if ('shippingCost' in b) {
        next.shippingCost = int(b.shippingCost, 0, 100_000_000, 'Ongkir');
        const subtotal = next.subtotal ?? next.items.reduce((s, i) => s + i.price * i.quantity, 0);
        next.total = Math.max(0, subtotal - next.discount) + next.shippingCost;
      }
      if (b.status && b.status !== o.status) {
        if (!ORDER_STATUSES.includes(b.status)) throw new HttpError(400, 'Status tidak dikenal.');
        // Stok dipotong saat pesanan "jadi" (Diproses/Dikirim/Selesai), dikembalikan bila dibatalkan / dikembalikan ke konfirmasi
        const shouldDeduct = COMMITTED_STATUSES.includes(b.status);
        if (shouldDeduct && !o.stockDeducted) {
          next.items = await applyStock(t, o.items, -1);
          becameCommitted = true;
        }
        if (!shouldDeduct && o.stockDeducted) next.items = await applyStock(t, o.items, 1);
        next = {
          ...next,
          status: b.status,
          stockDeducted: shouldDeduct,
          history: [
            ...(o.history ?? [{ status: o.status, at: o.createdAt }]),
            { status: b.status, at: nowLabel(), note: str(b.note, 200, 'Catatan', false) || undefined },
          ],
        };
      }
      await t.putOrder(next);
      return { order: next, products: await t.listProducts() };
    });
    // Pesanan sudah deal → kirim ke Jubelio (bila integrasi aktif).
    // Di Vercel ditunggu sampai selesai, karena fungsi dihentikan setelah respons terkirim.
    if (becameCommitted) {
      const push = pushOrderToJubelio({ store: db, files }, result.order.id);
      if (SERVERLESS) {
        await push;
        result.order = (await db.getOrder(result.order.id)) ?? result.order;
      } else void push;
    }
    return result;
  }, true);

  on('POST', '/api/admin/orders', async ({ body }) => {
    const order = await createManualOrder(db, (await body()) as Partial<ManualOrderPayload>);
    return { order };
  }, true);

  on('DELETE', '/api/admin/orders/:id', async ({ params }) => {
    await db.deleteOrder(decodeURIComponent(params[0]));
    return { ok: true };
  }, true);

  /* ── integrasi Jubelio ── */
  on('GET', '/api/admin/integrations/jubelio', () => getJubelioStatus(db), true);

  on('POST', '/api/admin/integrations/jubelio/sync', async () => {
    const status = await runJubelioSync({ store: db, files });
    return { status, ...(await adminData(db)) };
  }, true);

  /** Uji pemetaan memakai contoh data mentah dari Jubelio (tanpa koneksi). dryRun default true. */
  on('POST', '/api/admin/integrations/jubelio/sample', async ({ body }) => {
    const b = (await body()) as { items?: unknown; dryRun?: boolean };
    const items = Array.isArray(b.items) ? b.items : Array.isArray((b.items as { data?: unknown })?.data) ? (b.items as { data: unknown[] }).data : null;
    if (!items) throw new HttpError(400, 'Kirim { items: [...] } berisi data produk mentah dari Jubelio.');
    return importJubelioSample({ store: db, files }, items as Record<string, unknown>[], b.dryRun !== false);
  }, true);

  /** Kirim ulang pesanan ke Jubelio (mis. setelah gagal) */
  on('POST', '/api/admin/integrations/jubelio/orders/:id/push', async ({ params }) => {
    const id = decodeURIComponent(params[0]);
    const o = await db.getOrder(id);
    if (!o) throw new HttpError(404, 'Pesanan tidak ditemukan.');
    if (o.external?.jubelio?.error) await db.putOrder({ ...o, external: { ...o.external, jubelio: {} } });
    await pushOrderToJubelio({ store: db, files }, id);
    return { order: await db.getOrder(id) };
  }, true);

  /**
   * Sinkron Jubelio terjadwal (Vercel Cron / layanan cron lain).
   * Wajib header "Authorization: Bearer <CRON_SECRET>" — Vercel Cron mengirimnya otomatis bila CRON_SECRET diisi.
   */
  on('GET', '/api/cron/jubelio-sync', async ({ req }) => {
    const secret = process.env.CRON_SECRET;
    if (!secret || req.headers.authorization !== `Bearer ${secret}`) throw new HttpError(401, 'Tidak diizinkan.');
    return runJubelioSync({ store: db, files });
  });

  /* ── voucher ── */
  on('PUT', '/api/admin/vouchers/:code', async ({ params, body }) => {
    const originalCode = decodeURIComponent(params[0]);
    const v = (await body()) as Voucher;
    const code = str(v.code, 20, 'Kode').toUpperCase();
    if (!/^[A-Z0-9_-]{3,20}$/.test(code)) throw new HttpError(400, 'Kode voucher tidak valid.');
    if (code !== originalCode && (await db.getVoucher(code))) throw new HttpError(409, 'Kode voucher sudah dipakai.');
    await db.tx(async (t) => {
      const existing = await t.getVoucher(originalCode);
      if (existing && code !== originalCode) await t.deleteVoucher(originalCode);
      await t.putVoucher({ ...v, code, usedCount: existing?.usedCount ?? 0 });
    });
    return { vouchers: await db.listVouchers() };
  }, true);

  on('DELETE', '/api/admin/vouchers/:code', async ({ params }) => {
    await db.deleteVoucher(decodeURIComponent(params[0]));
    return { vouchers: await db.listVouchers() };
  }, true);

  /* ── unggah foto produk ── */
  on('POST', '/api/admin/upload', async ({ body }) => {
    const { dataUrl } = (await body()) as { dataUrl?: string };
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl ?? ''));
    if (!m) throw new HttpError(400, 'Format foto harus JPG, PNG, atau WEBP.');
    const type = IMAGE_TYPES[m[1]];
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length > 4 * 1024 * 1024) throw new HttpError(413, 'Ukuran foto maksimal 4 MB.');
    if (!type.magic(buf)) throw new HttpError(400, 'File bukan foto yang valid.');
    try {
      const url = await files.save(`${genId('img')}.${type.ext}`.toLowerCase(), buf, m[1]);
      return { url };
    } catch (e) {
      // Pesan asli ditampilkan ke admin supaya masalah penyimpanan mudah dikenali
      console.error('[api] upload foto gagal', e);
      throw new HttpError(502, `Gagal menyimpan foto: ${e instanceof Error ? e.message : String(e)}`);
    }
  }, true);

  /* ── unggah video produk ──
   * Video terlalu besar untuk lewat server Vercel (maks. 4,5 MB per permintaan), jadi:
   * - Vercel Blob → browser mengunggah langsung ke Blob memakai URL bertanda tangan
   * - penyimpanan lokal (dev / VPS) → browser mengirim file mentah ke server
   */
  on('GET', '/api/admin/upload/video/info', async () => {
    if (files.presignedUpload && files.accessMode) return { mode: 'blob' as const, access: await files.accessMode(), maxBytes: MAX_VIDEO_BYTES };
    if (files.kind === 'local' && files.list) return { mode: 'direct' as const, maxBytes: MAX_VIDEO_BYTES };
    throw new HttpError(400, 'Penyimpanan ini belum mendukung video. Gunakan Vercel Blob.');
  }, true);

  on('POST', '/api/admin/upload/video/presign', async ({ req, body }) => {
    if (!files.presignedUpload) throw new HttpError(400, 'Upload langsung hanya untuk Vercel Blob.');
    try {
      return await files.presignedUpload(await body(), req);
    } catch (e) {
      console.error('[api] presign video gagal', e);
      throw new HttpError(502, `Gagal menyiapkan upload video: ${e instanceof Error ? e.message : String(e)}`);
    }
  }, true);

  on('POST', '/api/admin/upload/video/done', async ({ body }) => {
    const { name } = (await body()) as { name?: string };
    if (!name || !SAFE_NAME.test(name) || !isVideoName(name)) throw new HttpError(400, 'Nama file video tidak valid.');
    const url = files.urlFor ? await files.urlFor(name) : null;
    if (!url) throw new HttpError(404, 'Video belum tersimpan. Coba unggah ulang.');
    return { url };
  }, true);

  on('PUT', '/api/admin/upload/video/direct', async ({ req, url }) => {
    if (files.kind !== 'local' || !files.list) throw new HttpError(400, 'Upload langsung ke server hanya untuk penyimpanan lokal.');
    const name = url.searchParams.get('name') ?? '';
    if (!SAFE_NAME.test(name) || !isVideoName(name)) throw new HttpError(400, 'Nama file video tidak valid.');
    const buf = await readRaw(req, MAX_VIDEO_BYTES);
    if (!isVideoBuffer(buf)) throw new HttpError(400, 'File bukan video MP4/WebM yang valid.');
    return { url: await files.save(name, buf, name.endsWith('.webm') ? 'video/webm' : 'video/mp4') };
  }, true);

  /* ── pengaturan & data ── */
  on('PUT', '/api/admin/settings', async ({ body }) => {
    const s = (await body()) as StoreSettings;
    const clean: StoreSettings = { ...DEFAULT_SETTINGS };
    for (const k of Object.keys(DEFAULT_SETTINGS) as (keyof StoreSettings)[]) {
      if (s[k] !== undefined && typeof s[k] === typeof DEFAULT_SETTINGS[k]) (clean as unknown as Record<string, unknown>)[k] = s[k];
    }
    await db.setSettings(clean);
    return { settings: clean };
  }, true);

  on('GET', '/api/admin/backup', async (): Promise<BackupData> => ({
    version: 1,
    exportedAt: new Date().toISOString(),
    products: await db.listProducts(),
    orders: await db.listOrders(),
    vouchers: await db.listVouchers(),
    settings: await db.getSettings(),
  }), true);

  on('POST', '/api/admin/restore', async ({ body }) => {
    const data = (await body()) as Partial<BackupData>;
    if (!Array.isArray(data.products) || !Array.isArray(data.orders) || !Array.isArray(data.vouchers))
      throw new HttpError(400, 'Format file backup tidak dikenali.');
    await db.tx(async (t) => {
      await t.replaceAll(data.products!, data.orders!, data.vouchers!);
      if (data.settings) await t.setSettings({ ...DEFAULT_SETTINGS, ...data.settings });
    });
    return adminData(db);
  }, true);

  on('POST', '/api/admin/reset', async () => {
    await db.tx((t) => t.replaceAll(INITIAL_PRODUCTS, INITIAL_ORDERS, INITIAL_VOUCHERS));
    return adminData(db);
  }, true);

  /** Handler Node: (req, res, next) — dipakai Vite dev server, server produksi, dan fungsi Vercel */
  /** Kirim halaman HTML */
  const sendHtml = (req: IncomingMessage, res: ServerResponse, status: number, html: string, cache: string) => {
    res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': cache });
    res.end(req.method === 'HEAD' ? undefined : html);
  };

  /** Halaman yang dirender server: /produk/…, beranda untuk bot, sitemap & robots. true = sudah dilayani. */
  const servePage = async (req: IncomingMessage, res: ServerResponse, url: URL): Promise<boolean> => {
    const origin = siteOrigin(req);
    if (url.pathname === '/robots.txt') {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600, s-maxage=86400' });
      res.end(req.method === 'HEAD' ? undefined : renderRobots(origin));
      return true;
    }
    if (url.pathname === '/sitemap.xml') {
      const xml = renderSitemap(await db.listProducts(), origin);
      res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=600, s-maxage=3600' });
      res.end(req.method === 'HEAD' ? undefined : xml);
      return true;
    }
    const html = options.indexHtml?.();
    if (!html) return false; // development: halaman dilayani Vite
    const settings = await db.getSettings();
    if (url.pathname === '/' || url.pathname === '/index.html') {
      if (!BOT_UA.test(String(req.headers['user-agent'] ?? ''))) return false;
      sendHtml(req, res, 200, renderHomePage(html, settings, origin), 'public, max-age=0, s-maxage=600');
      return true;
    }
    const id = productIdFromPath(url.pathname);
    if (id === null) return false;
    const p = await db.getProduct(id);
    if (!p || p.isHidden) {
      // Aplikasi tetap dimuat (menampilkan "produk tidak ditemukan"), tapi tidak diindeks mesin pencari
      const page = renderHomePage(html, settings, origin).replace('</head>', '    <meta name="robots" content="noindex" />\n  </head>');
      sendHtml(req, res, 404, page, 'public, max-age=0, s-maxage=60');
      return true;
    }
    // Disimpan sebentar di CDN; perubahan harga/foto muncul paling lambat ~5 menit
    sendHtml(req, res, 200, renderProductPage(html, p, settings, origin), 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400');
    return true;
  };

  /** Foto & video hasil unggahan: /uploads/<nama-file> (penyimpanan lokal & Blob private) */
  const serveUpload = async (req: IncomingMessage, res: ServerResponse, name: string) => {
    if (!SAFE_NAME.test(name)) return send(res, 404, { error: 'File tidak ditemukan.' });
    // Video di Blob private → alihkan ke URL bertanda tangan (bisa di-seek, dilayani CDN Blob)
    if (isVideoName(name) && files.redirectUrl) {
      const target = await files.redirectUrl(name).catch((e) => {
        console.error('[api] gagal membuat link video', e);
        return null;
      });
      if (!target) return send(res, 404, { error: 'Video tidak ditemukan.' });
      res.writeHead(302, { Location: target, 'Cache-Control': 'public, max-age=3600, s-maxage=3600' });
      return res.end();
    }
    // Permintaan sebagian (Range) — dibutuhkan pemutar video, terutama Safari/iPhone
    const m = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range ?? ''));
    const range = m && (m[1] || m[2]) ? { start: m[1] ? Number(m[1]) : 0, end: m[2] ? Number(m[2]) : undefined } : undefined;
    const file = await files.open?.(name, range).catch(() => null);
    if (!file) return send(res, 404, { error: 'File tidak ditemukan.' });
    const headers: Record<string, string> = {
      'Content-Type': file.contentType,
      // s-maxage: disimpan di CDN Vercel sehingga Blob tidak dibaca ulang tiap kali foto ditampilkan
      'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    };
    if (file.size !== undefined) headers['Accept-Ranges'] = 'bytes';
    if (file.range && file.size !== undefined) {
      headers['Content-Range'] = `bytes ${file.range.start}-${file.range.end}/${file.size}`;
      headers['Content-Length'] = String(file.range.end - file.range.start + 1);
      res.writeHead(206, headers);
    } else {
      if (file.size !== undefined) headers['Content-Length'] = String(file.size);
      res.writeHead(200, headers);
    }
    if (req.method === 'HEAD') {
      file.stream.destroy();
      return res.end();
    }
    // Bila unduhan dari Blob putus di tengah jalan, tutup respons tanpa menjatuhkan server
    file.stream.on('error', (err) => {
      console.error('[api] gagal membaca file', err);
      res.destroy();
    });
    file.stream.pipe(res);
  };

  return async (req: IncomingMessage, res: ServerResponse, next?: () => void) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const isApi = url.pathname.startsWith('/api/');
    const isRead = req.method === 'GET' || req.method === 'HEAD';
    const isUpload = isRead && url.pathname.startsWith('/uploads/');
    const isPage =
      isRead &&
      (url.pathname === '/robots.txt' ||
        url.pathname === '/sitemap.xml' ||
        url.pathname.startsWith('/produk/') ||
        ((url.pathname === '/' || url.pathname === '/index.html') && BOT_UA.test(String(req.headers['user-agent'] ?? ''))));
    if (!isApi && !isUpload && !isPage) return next ? next() : send(res, 404, { error: 'Not found' });
    // Development tanpa index.html hasil build: halaman produk dilayani Vite (aplikasi React)
    if (isPage && !options.indexHtml && url.pathname !== '/robots.txt' && url.pathname !== '/sitemap.xml' && next) return next();

    try {
      await ensureReady();
    } catch (e) {
      console.error('[api] gagal menyiapkan database', e);
      if (isPage && next) return next(); // halaman tetap bisa dibuka (tanpa pratinjau)
      return send(res, 503, { error: `Server sedang tidak bisa terhubung ke database. ${dbErrorHint(e)}` });
    }

    if (isUpload) {
      try {
        let name = url.pathname.slice('/uploads/'.length);
        try {
          name = decodeURIComponent(name);
        } catch {
          /* nama tidak valid → 404 */
        }
        return await serveUpload(req, res, name);
      } catch (e) {
        console.error('[api] gagal menyajikan file', e);
        return res.headersSent ? res.destroy() : send(res, 500, { error: 'Gagal membaca file.' });
      }
    }

    if (isPage) {
      try {
        if (await servePage(req, res, url)) return;
      } catch (e) {
        console.error('[api] gagal merender halaman', e);
        const html = options.indexHtml?.();
        if (html && !res.headersSent) return sendHtml(req, res, 200, html, 'no-store');
      }
      return next ? next() : send(res, 404, { error: 'Not found' });
    }

    const route = routes.find((r) => r.method === req.method && r.pattern.test(url.pathname));
    if (!route) return send(res, 404, { error: 'Endpoint tidak ditemukan.' });

    try {
      if (req.method !== 'GET') {
        // Lindungi dari CSRF: permintaan pengubah data harus dari origin yang sama
        const origin = req.headers.origin;
        const host = req.headers['x-forwarded-host'] ?? req.headers.host;
        let originHost: string | null = null;
        try {
          originHost = origin ? new URL(origin).host : null;
        } catch {
          originHost = ''; // mis. "Origin: null" → tolak
        }
        if (origin && originHost !== host) throw new HttpError(403, 'Origin tidak diizinkan.');
      }
      if (route.admin && !(await db.isValidSession(parseCookies(req)[SESSION_COOKIE])))
        throw new HttpError(401, 'Sesi admin berakhir. Silakan masuk lagi.');

      const params = url.pathname.match(route.pattern)!.slice(1);
      const result = await route.handler({ req, res, params, url, body: () => readBody(req) });
      send(res, 200, result);
    } catch (e) {
      if (e instanceof HttpError) return send(res, e.status, { error: e.message });
      console.error('[api]', e);
      send(res, 500, { error: 'Terjadi kesalahan di server.' });
    }
  };
}
