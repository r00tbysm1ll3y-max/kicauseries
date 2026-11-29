import type {
  AdminStateData,
  BackupData,
  CheckoutPayload,
  ManualOrderPayload,
  OrderPatch,
  Product,
  ProductReview,
  PublicStoreData,
  StoreOrder,
  StoreSettings,
  Voucher,
} from '../types/shop';

export interface JubelioStatus {
  configured: boolean;
  syncMinutes?: number;
  pushOrders?: boolean;
  running?: boolean;
  lastSyncAt?: string;
  lastOk?: boolean;
  lastError?: string;
  lastResult?: { total: number; created: number; updated: number; hidden: number; skipped: { externalId: string; reason: string }[] };
}

export interface JubelioSampleResult {
  total: number;
  created: number;
  updated: number;
  hidden: number;
  skipped: { externalId: string; reason: string }[];
  preview?: { id: string; name: string; sku?: string; price: number; stock: number; category: string; variants: string[]; isHidden?: boolean }[];
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Tidak bisa terhubung ke server. Periksa koneksi internet.');
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) throw new ApiError(res.status, data.error ?? `Terjadi kesalahan (${res.status}).`);
  return data;
}

const enc = encodeURIComponent;

export const api = {
  store: () => request<PublicStoreData>('GET', '/api/store'),
  placeOrder: (p: CheckoutPayload) => request<{ order: StoreOrder }>('POST', '/api/orders', p),
  addReview: (productId: string, r: Pick<ProductReview, 'author' | 'rating' | 'variant' | 'comment'>) =>
    request<{ product: Product }>('POST', `/api/products/${enc(productId)}/reviews`, r),

  admin: {
    login: (username: string, password: string) => request<AdminStateData>('POST', '/api/admin/login', { username, password }),
    logout: () => request<{ ok: true }>('POST', '/api/admin/logout', {}),
    state: () => request<AdminStateData>('GET', '/api/admin/state'),
    account: (currentPassword: string, username: string, newPassword: string) =>
      request<{ adminUsername: string }>('POST', '/api/admin/account', { currentPassword, username, newPassword }),
    putProduct: (p: Product) => request<{ product: Product }>('PUT', `/api/admin/products/${enc(p.id)}`, p),
    patchProduct: (id: string, patch: Partial<Product>) =>
      request<{ product: Product }>('PATCH', `/api/admin/products/${enc(id)}`, patch),
    deleteProduct: (id: string) => request('DELETE', `/api/admin/products/${enc(id)}`),
    deleteReview: (pid: string, rid: string) =>
      request<{ product: Product }>('DELETE', `/api/admin/products/${enc(pid)}/reviews/${enc(rid)}`),
    replyReview: (pid: string, rid: string, reply: string) =>
      request<{ product: Product }>('PUT', `/api/admin/products/${enc(pid)}/reviews/${enc(rid)}/reply`, { reply }),
    patchOrder: (id: string, patch: OrderPatch) =>
      request<{ order: StoreOrder; products: Product[] }>('PATCH', `/api/admin/orders/${enc(id)}`, patch),
    deleteOrder: (id: string) => request('DELETE', `/api/admin/orders/${enc(id)}`),
    createOrder: (p: ManualOrderPayload) => request<{ order: StoreOrder }>('POST', '/api/admin/orders', p),
    putVoucher: (v: Voucher, originalCode: string) =>
      request<{ vouchers: Voucher[] }>('PUT', `/api/admin/vouchers/${enc(originalCode)}`, v),
    deleteVoucher: (code: string) => request<{ vouchers: Voucher[] }>('DELETE', `/api/admin/vouchers/${enc(code)}`),
    putSettings: (s: StoreSettings) => request<{ settings: StoreSettings }>('PUT', '/api/admin/settings', s),
    jubelioStatus: () => request<JubelioStatus>('GET', '/api/admin/integrations/jubelio'),
    jubelioSync: () => request<AdminStateData & { status: JubelioStatus }>('POST', '/api/admin/integrations/jubelio/sync', {}),
    jubelioSample: (items: unknown, dryRun: boolean) =>
      request<JubelioSampleResult>('POST', '/api/admin/integrations/jubelio/sample', { items, dryRun }),
    jubelioPushOrder: (orderId: string) =>
      request<{ order: StoreOrder }>('POST', `/api/admin/integrations/jubelio/orders/${enc(orderId)}/push`, {}),
    upload: (dataUrl: string) => request<{ url: string }>('POST', '/api/admin/upload', { dataUrl }),
    backup: () => request<BackupData>('GET', '/api/admin/backup'),
    restore: (d: BackupData) => request<AdminStateData>('POST', '/api/admin/restore', d),
    reset: () => request<AdminStateData>('POST', '/api/admin/reset', {}),
  },
};
