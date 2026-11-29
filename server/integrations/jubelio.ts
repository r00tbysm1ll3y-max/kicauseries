/**
 * Konektor Jubelio — NONAKTIF sampai variabel lingkungan diisi (lihat docs/INTEGRASI-JUBELIO.md).
 *
 * ┌────────────────────────────────────────────────────────────────────────────────────────┐
 * │ PENTING: Bagian bertanda "VERIFY" (alamat endpoint, cara login, nama field) disusun dari │
 * │ referensi publik yang terbatas. Cocokkan dengan dokumentasi API Jubelio resmi begitu     │
 * │ akses tersedia. Semua yang spesifik Jubelio ada di file ini saja; mesin sinkronisasi     │
 * │ (sync.ts), database, dan tampilan tidak perlu diubah.                                     │
 * └────────────────────────────────────────────────────────────────────────────────────────┘
 */
import type { StoreOrder } from '../../src/types/shop.ts';
import type { Store } from '../store/store.ts';
import type { Runtime } from '../runtime.ts';
import { genId } from '../../src/lib/utils.ts';
import { upsertExternalProducts, type ExternalProduct, type ExternalVariant, type SyncResult } from './sync.ts';

/* ───────────── Konfigurasi (dari environment, bukan dari kode) ───────────── */

export interface JubelioConfig {
  apiUrl: string;
  email: string;
  password: string;
  syncMinutes: number;
  pushOrders: boolean;
  locationId?: string;
}

export const getJubelioConfig = (): JubelioConfig | null => {
  const email = process.env.JUBELIO_EMAIL?.trim();
  const password = process.env.JUBELIO_PASSWORD;
  if (!email || !password) return null;
  return {
    apiUrl: (process.env.JUBELIO_API_URL ?? 'https://api.jubelio.com').replace(/\/+$/, ''),
    email,
    password,
    syncMinutes: Math.max(5, Number(process.env.JUBELIO_SYNC_MINUTES) || 30),
    pushOrders: process.env.JUBELIO_PUSH_ORDERS !== 'false',
    locationId: process.env.JUBELIO_LOCATION_ID?.trim() || undefined,
  };
};

/* ───────────── Status (disimpan di database, tampil di Seller Centre) ───────────── */

export interface JubelioStatus {
  configured: boolean;
  syncMinutes?: number;
  pushOrders?: boolean;
  running?: boolean;
  lastSyncAt?: string;
  lastOk?: boolean;
  lastError?: string;
  lastResult?: Omit<SyncResult, 'preview'>;
}

const STATUS_KEY = 'integration_jubelio';
let running = false;

export const getJubelioStatus = async (db: Store): Promise<JubelioStatus> => {
  const cfg = getJubelioConfig();
  const saved = (await db.getKv<Omit<JubelioStatus, 'configured'>>(STATUS_KEY)) ?? {};
  return { ...saved, configured: Boolean(cfg), syncMinutes: cfg?.syncMinutes, pushOrders: cfg?.pushOrders, running };
};

const saveStatus = async (db: Store, patch: Partial<JubelioStatus>) => {
  const { configured: _c, running: _r, syncMinutes: _s, pushOrders: _p, ...rest } = { ...(await getJubelioStatus(db)), ...patch };
  void _c;
  void _r;
  void _s;
  void _p;
  await db.setKv(STATUS_KEY, rest);
};

/** Unduh foto dari Jubelio lalu simpan ke penyimpanan sendiri (Supabase Storage / disk) */
const IMG_EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const importImageWith = (rt: Runtime) => async (url: string): Promise<string | undefined> => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const type = (res.headers.get('content-type') ?? '').split(';')[0].trim();
  const ext = IMG_EXT[type];
  if (!ext) throw new Error(`bukan foto (${type || 'tanpa tipe'})`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > 8 * 1024 * 1024) throw new Error('foto lebih dari 8 MB');
  return rt.files.save(`${genId('jb')}.${ext}`.toLowerCase(), buf, type);
};

/* ───────────── Klien HTTP ───────────── */

let tokenCache: { token: string; at: number } | null = null;
const TOKEN_TTL_MS = 6 * 3600 * 1000; // VERIFY: masa berlaku token Jubelio

async function getToken(cfg: JubelioConfig): Promise<string> {
  if (tokenCache && Date.now() - tokenCache.at < TOKEN_TTL_MS) return tokenCache.token;
  // VERIFY: endpoint & bentuk body login
  const res = await fetch(`${cfg.apiUrl}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: cfg.email, password: cfg.password }),
  });
  const data = (await res.json().catch(() => ({}))) as { token?: string; message?: string };
  if (!res.ok || !data.token) throw new Error(`Login Jubelio gagal (${res.status})${data.message ? `: ${data.message}` : ''}`);
  tokenCache = { token: data.token, at: Date.now() };
  return data.token;
}

async function jubelioRequest<T>(cfg: JubelioConfig, path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const token = await getToken(cfg);
  const res = await fetch(`${cfg.apiUrl}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      // VERIFY: format header otorisasi (token mentah atau "Bearer <token>")
      Authorization: token,
      ...(init.headers ?? {}),
    },
  });
  if (res.status === 401 && retry) {
    tokenCache = null; // token kedaluwarsa → login ulang sekali
    return jubelioRequest<T>(cfg, path, init, false);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Jubelio ${path} → ${res.status}: ${JSON.stringify(body).slice(0, 300)}`);
  return body as T;
}

/* ───────────── Pemetaan data produk Jubelio → ExternalProduct ───────────── */

type Raw = Record<string, unknown>;

const num = (...vals: unknown[]): number | undefined => {
  for (const v of vals) {
    const n = typeof v === 'string' ? Number(v) : v;
    if (typeof n === 'number' && Number.isFinite(n)) return n;
  }
  return undefined;
};
const str = (...vals: unknown[]): string | undefined => {
  for (const v of vals) if (typeof v === 'string' && v.trim()) return v.trim();
  return undefined;
};
const stripHtml = (s?: string) => (s ?? '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim();

/**
 * VERIFY: nama field di respons Jubelio. Setiap field membaca beberapa kemungkinan nama,
 * ambil yang pertama terisi. Cukup sesuaikan daftar di sini bila nama field berbeda.
 */
export const JUBELIO_FIELDS = {
  groupId: ['item_group_id', 'group_id', 'id'],
  groupName: ['item_group_name', 'item_name', 'name'],
  groupSku: ['item_code', 'sku'],
  category: ['item_category_name', 'category_name', 'category'],
  brand: ['brand_name', 'brand'],
  description: ['description', 'item_description'],
  weightGram: ['weight_in_gram', 'package_weight', 'weight'],
  isActive: ['is_active', 'active'],
  variants: ['variants', 'product_skus', 'items'],
  images: ['images', 'item_images'],
  thumbnail: ['thumbnail', 'image', 'image_url'],
  // per varian
  variantId: ['item_id', 'id'],
  variantSku: ['item_code', 'sku'],
  variantName: ['variation_name', 'item_name', 'name'],
  variantValues: ['variation_values', 'variant_values'],
  variantBarcode: ['barcode', 'upc'],
  variantPrice: ['sell_price', 'price', 'sale_price'],
  variantStock: ['available_qty', 'qty_available', 'end_qty', 'stock', 'qty'],
} as const;

const pick = (o: Raw, keys: readonly string[]) => keys.map((k) => o[k]);

export function mapJubelioItem(raw: Raw): ExternalProduct {
  const F = JUBELIO_FIELDS;
  const groupName = str(...pick(raw, F.groupName)) ?? '';
  const rawVariants = (pick(raw, F.variants).find(Array.isArray) as Raw[] | undefined) ?? [raw];

  const variants: ExternalVariant[] = rawVariants.map((v) => {
    const values = pick(v, F.variantValues).find(Array.isArray) as Raw[] | undefined;
    const fromValues = values?.map((x) => str(x.value, x.label, x.name)).filter(Boolean).join(' - ');
    let name = fromValues || str(...pick(v, F.variantName)) || groupName;
    // Nama varian Jubelio kadang "Nama Produk - Merah"; ambil bagian setelah nama produk
    if (groupName && name.startsWith(groupName) && name.length > groupName.length) name = name.slice(groupName.length).replace(/^[\s\-–:/]+/, '') || name;
    return {
      externalId: str(String(pick(v, F.variantId).find((x) => x !== undefined && x !== null) ?? '')),
      name,
      sku: str(...pick(v, F.variantSku)),
      barcode: str(...pick(v, F.variantBarcode)),
      price: num(...pick(v, F.variantPrice)),
      stock: num(...pick(v, F.variantStock)),
    };
  });

  const imgList = pick(raw, F.images).find(Array.isArray) as (Raw | string)[] | undefined;
  const images = (imgList ?? [])
    .map((i) => (typeof i === 'string' ? i : str(i.url, i.image_url, i.thumbnail)))
    .filter((u): u is string => Boolean(u));
  const thumb = str(...pick(raw, F.thumbnail));
  if (thumb && !images.includes(thumb)) images.push(thumb);

  const prices = variants.map((v) => v.price).filter((p): p is number => typeof p === 'number');
  const stocks = variants.map((v) => v.stock).filter((s): s is number => typeof s === 'number');
  const activeRaw = pick(raw, F.isActive).find((x) => x !== undefined);

  return {
    externalId: String(pick(raw, F.groupId).find((x) => x !== undefined && x !== null) ?? ''),
    name: groupName,
    sku: rawVariants.length > 1 ? str(...pick(raw, F.groupSku)) : undefined,
    brand: str(...pick(raw, F.brand)),
    categoryName: str(...pick(raw, F.category)),
    description: stripHtml(str(...pick(raw, F.description))),
    price: prices.length ? Math.min(...prices) : 0,
    stock: stocks.reduce((s, x) => s + x, 0),
    weightGram: num(...pick(raw, F.weightGram)),
    images,
    isActive: activeRaw === undefined ? true : activeRaw === true || activeRaw === 1 || activeRaw === 'true',
    variants,
  };
}

/* ───────────── Ambil semua produk ───────────── */

async function fetchAllJubelioItems(cfg: JubelioConfig): Promise<Raw[]> {
  const all: Raw[] = [];
  const pageSize = 100;
  for (let page = 1; page <= 200; page++) {
    // VERIFY: endpoint daftar produk & nama parameter halaman
    const res = await jubelioRequest<{ data?: Raw[]; totalCount?: number }>(cfg, `/inventory/items/?page=${page}&pageSize=${pageSize}`);
    const rows = res.data ?? [];
    all.push(...rows);
    if (rows.length < pageSize || (res.totalCount !== undefined && all.length >= res.totalCount)) break;
  }
  return all;
}

/** Sinkron sekarang: ambil semua produk Jubelio → perbarui katalog web */
export async function runJubelioSync(rt: Runtime): Promise<JubelioStatus> {
  const db = rt.store;
  const cfg = getJubelioConfig();
  if (!cfg) throw new Error('Jubelio belum dikonfigurasi (isi JUBELIO_EMAIL & JUBELIO_PASSWORD).');
  if (running) return getJubelioStatus(db);
  running = true;
  try {
    const raw = await fetchAllJubelioItems(cfg);
    const items = raw.map(mapJubelioItem);
    // complete:true → produk Jubelio yang tidak ada lagi akan disembunyikan.
    // Pengaman: jangan sembunyikan apa-apa bila API mengembalikan daftar kosong.
    const result = await upsertExternalProducts(db, 'jubelio', items, { complete: items.length > 0, importImage: importImageWith(rt) });
    const { preview: _p, ...summary } = result;
    void _p;
    await saveStatus(db, { lastSyncAt: new Date().toISOString(), lastOk: true, lastError: undefined, lastResult: summary });
  } catch (e) {
    await saveStatus(db, { lastSyncAt: new Date().toISOString(), lastOk: false, lastError: e instanceof Error ? e.message : String(e) });
  } finally {
    running = false;
  }
  return getJubelioStatus(db);
}

/** Uji pemetaan tanpa koneksi: kirim contoh data mentah Jubelio, lihat hasilnya (dryRun = tidak disimpan) */
export function importJubelioSample(rt: Runtime, rawItems: Raw[], dryRun: boolean): Promise<SyncResult> {
  return upsertExternalProducts(rt.store, 'jubelio', rawItems.map(mapJubelioItem), {
    complete: false,
    dryRun,
    importImage: importImageWith(rt),
  });
}

/* ───────────── Kirim pesanan ke Jubelio ───────────── */

/**
 * Dipanggil saat pesanan web berstatus "Diproses" (sudah deal). Hasilnya disimpan di order.external.jubelio.
 * Hanya item dari produk Jubelio yang dikirim; item tanpa pasangan di Jubelio dilewati.
 */
export async function pushOrderToJubelio(rt: Runtime, orderId: string): Promise<void> {
  const db = rt.store;
  const cfg = getJubelioConfig();
  if (!cfg || !cfg.pushOrders) return;
  const order = await db.getOrder(orderId);
  if (!order || order.external?.jubelio?.orderId) return; // sudah terkirim

  const save = async (patch: NonNullable<NonNullable<StoreOrder['external']>['jubelio']>) => {
    const fresh = await db.getOrder(orderId);
    if (fresh) await db.putOrder({ ...fresh, external: { ...(fresh.external ?? {}), jubelio: { ...(fresh.external?.jubelio ?? {}), ...patch } } });
  };

  try {
    const products = new Map((await db.listProducts()).map((p) => [p.id, p]));
    const lines = order.items
      .map((i) => {
        const p = i.productId ? products.get(i.productId) : undefined;
        if (!p || p.source !== 'jubelio') return null;
        const v = p.variantOptions?.find((x) => x.name === i.variant);
        return {
          // VERIFY: nama field item pesanan
          item_id: v?.externalId ? Number(v.externalId) || v.externalId : undefined,
          item_code: i.sku ?? v?.sku ?? p.sku,
          description: `${i.name} (${i.variant})`,
          qty_in_base: i.quantity,
          price: i.price,
          amount: i.price * i.quantity,
          location_id: cfg.locationId ? Number(cfg.locationId) || cfg.locationId : undefined,
        };
      })
      .filter(Boolean);
    if (lines.length === 0) {
      await save({ error: 'Tidak ada item yang terhubung ke produk Jubelio', syncedAt: new Date().toISOString() });
      return;
    }
    // VERIFY: endpoint & bentuk body pesanan penjualan
    const payload = {
      salesorder_no: order.id,
      transaction_date: new Date(order.createdAtTs ?? Date.now()).toISOString(),
      customer_name: order.buyerName,
      customer_phone: order.buyerPhone,
      shipping_full_name: order.buyerName,
      shipping_phone: order.buyerPhone,
      shipping_address: order.buyerAddress,
      note: [order.buyerNote, `Pesanan web ${order.id}`, order.paymentMethod].filter(Boolean).join(' | '),
      sub_total: order.subtotal ?? order.items.reduce((s, i) => s + i.price * i.quantity, 0),
      total_disc: order.discount,
      shipping_cost: order.shippingCost ?? 0,
      grand_total: order.total,
      location_id: cfg.locationId ? Number(cfg.locationId) || cfg.locationId : undefined,
      items: lines,
    };
    const res = await jubelioRequest<Raw>(cfg, '/sales/orders/', { method: 'POST', body: JSON.stringify(payload) });
    const jubelioId = str(String(res.id ?? res.salesorder_id ?? ''));
    await save({ orderId: jubelioId ?? 'terkirim', syncedAt: new Date().toISOString(), error: undefined });
  } catch (e) {
    await save({ error: e instanceof Error ? e.message : String(e), syncedAt: new Date().toISOString() });
  }
}

/* ───────────── Penjadwal otomatis ───────────── */

let schedulerStarted = false;

export function startJubelioScheduler(rt: Runtime) {
  const cfg = getJubelioConfig();
  if (!cfg || schedulerStarted) return;
  schedulerStarted = true;
  console.log(`[jubelio] aktif — sinkron produk tiap ${cfg.syncMinutes} menit`);
  const tick = () => void runJubelioSync(rt).then((s) => !s.lastOk && console.error('[jubelio]', s.lastError));
  setTimeout(tick, 10_000).unref?.();
  setInterval(tick, cfg.syncMinutes * 60_000).unref?.();
}
