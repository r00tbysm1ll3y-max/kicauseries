import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_SETTINGS } from '../data/catalog';
import type {
  AdminStateData,
  BackupData,
  BuyerProfile,
  CartItem,
  CheckoutPayload,
  ManualOrderPayload,
  OrderPatch,
  OrderStatus,
  Product,
  ProductReview,
  StoreOrder,
  StoreSettings,
  Voucher,
} from '../types/shop';
import { api, ApiError } from '../lib/api';
import { genId } from '../lib/utils';
import { variantPrice, variantSku, variantStock } from '../lib/product';

/** Hanya data milik pengunjung yang disimpan di browser. Data toko ada di server. */
const KEYS = {
  cart: 'kicauseries_cart_v1',
  wishlist: 'kicauseries_wishlist_v1',
  buyer: 'kicauseries_buyer_v1',
} as const;

/** Kunci versi lama (sebelum ada server) — dipakai untuk fitur impor data lama */
const LEGACY = {
  products: 'kicauseries_products_v2',
  orders: 'kicauseries_orders_v1',
  vouchers: 'kicauseries_vouchers_v1',
  settings: 'kicauseries_settings_v1',
} as const;

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw !== null) return JSON.parse(raw) as T;
  } catch {
    // abaikan data rusak
  }
  return fallback;
}

function usePersistentState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => readStorage<T>(key, initial));
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // kuota penuh / mode privat
    }
  }, [key, value]);
  return [value, setValue] as const;
}

export type ToastKind = 'success' | 'error' | 'info';
export interface ToastState {
  id: number;
  message: string;
  kind: ToastKind;
}

const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Terjadi kesalahan.');

export function useStore() {
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadError, setLoadError] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [orders, setOrders] = useState<StoreOrder[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminUsername, setAdminUsername] = useState('');

  const [cart, setCart] = usePersistentState<CartItem[]>(KEYS.cart, []);
  const [wishlist, setWishlist] = usePersistentState<string[]>(KEYS.wishlist, []);
  const [buyer, setBuyer] = usePersistentState<BuyerProfile>(KEYS.buyer, { name: '', phone: '', address: '' });

  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const knownOrderIds = useRef<Set<string> | null>(null);

  const showToast = useCallback((message: string, kind: ToastKind = 'success') => {
    window.clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), message, kind });
    toastTimer.current = window.setTimeout(() => setToast(null), 3000);
  }, []);

  const applyAdminState = useCallback(
    (d: AdminStateData) => {
      setProducts(d.products);
      setVouchers(d.vouchers);
      setSettings({ ...DEFAULT_SETTINGS, ...d.settings });
      setOrders(d.orders);
      setAdminUsername(d.adminUsername);
      setIsAdmin(true);
      // Beri tahu admin kalau ada pesanan baru sejak pengecekan terakhir
      const ids = new Set(d.orders.map((o) => o.id));
      if (knownOrderIds.current) {
        const fresh = d.orders.filter((o) => !knownOrderIds.current!.has(o.id));
        if (fresh.length) showToast(`🔔 ${fresh.length} pesanan baru masuk! (${fresh[0].id})`, 'info');
      }
      knownOrderIds.current = ids;
    },
    [showToast]
  );

  const handleAuthError = useCallback(
    (e: unknown) => {
      if (e instanceof ApiError && e.status === 401) {
        setIsAdmin(false);
        setOrders([]);
        knownOrderIds.current = null;
      }
      showToast(errMsg(e), 'error');
    },
    [showToast]
  );

  /** Muat data publik, lalu data admin jika sesi admin masih aktif */
  const reload = useCallback(async () => {
    try {
      const pub = await api.store();
      setProducts(pub.products);
      setVouchers(pub.vouchers);
      setSettings({ ...DEFAULT_SETTINGS, ...pub.settings });
      try {
        applyAdminState(await api.admin.state());
      } catch {
        setIsAdmin(false);
      }
      setLoadState('ready');
    } catch (e) {
      setLoadError(errMsg(e));
      setLoadState((s) => (s === 'ready' ? s : 'error'));
    }
  }, [applyAdminState]);

  useEffect(() => {
    void reload();
  }, [reload]);

  // Admin: cek pesanan baru tiap 30 detik. Pengunjung: segarkan stok/harga tiap 2 menit.
  useEffect(() => {
    const id = window.setInterval(
      () => {
        if (document.hidden) return;
        if (isAdmin) api.admin.state().then(applyAdminState).catch(handleAuthError);
        else
          api
            .store()
            .then((pub) => {
              setProducts(pub.products);
              setVouchers(pub.vouchers);
              setSettings({ ...DEFAULT_SETTINGS, ...pub.settings });
            })
            .catch(() => undefined);
      },
      isAdmin ? 30_000 : 120_000
    );
    return () => window.clearInterval(id);
  }, [isAdmin, applyAdminState, handleAuthError]);

  /** Jalankan aksi admin; kalau gagal tampilkan pesan & sinkronkan ulang dari server */
  const run = async <T,>(fn: () => Promise<T>, success?: string): Promise<T | undefined> => {
    try {
      const r = await fn();
      if (success) showToast(success);
      return r;
    } catch (e) {
      handleAuthError(e);
      if (!(e instanceof ApiError && e.status === 401)) void reload();
      return undefined;
    }
  };

  const replaceProduct = (p: Product) =>
    setProducts((prev) => (prev.some((x) => x.id === p.id) ? prev.map((x) => (x.id === p.id ? p : x)) : [p, ...prev]));

  /* ───────────── Keranjang & Wishlist (lokal) ───────────── */

  const addToCart = (product: Product, variant?: string, quantity = 1, silent = false) => {
    const chosen = variant || product.variants[0];
    if (variantStock(product, chosen) <= 0) {
      showToast('Maaf, stok produk ini sedang habis.', 'error');
      return false;
    }
    // Stok di web hanya perkiraan; jumlah final dikonfirmasi admin via WhatsApp
    setCart((prev) => {
      const ex = prev.find((i) => i.productId === product.id && i.variant === chosen && !i.isCustom);
      if (ex) {
        return prev.map((i) => (i.id === ex.id ? { ...i, quantity: Math.min(99, i.quantity + quantity), selected: true } : i));
      }
      return [
        ...prev,
        {
          id: genId('c'),
          productId: product.id,
          name: product.name,
          variant: chosen,
          sku: variantSku(product, chosen),
          price: variantPrice(product, chosen),
          originalPrice: product.originalPrice,
          quantity: Math.min(99, quantity),
          selected: true,
          visual: product.visual,
          imageUrl: product.imageUrl,
        },
      ];
    });
    if (!silent) showToast(`Masuk keranjang: ${product.name.slice(0, 32)}…`);
    return true;
  };

  const addCustomToCart = (item: CartItem) => {
    setCart((prev) => [item, ...prev]);
    showToast('Desain custom berhasil ditambahkan ke keranjang!');
  };

  const updateCartQty = (id: string, delta: number) => {
    setCart((prev) =>
      prev.map((i) => {
        if (i.id !== id) return i;
        const max = i.isCustom ? 10 : 99;
        const next = Math.min(max, Math.max(1, i.quantity + delta));
        if (delta > 0 && next === i.quantity) showToast(`Maksimal ${max} pcs.`, 'info');
        return { ...i, quantity: next };
      })
    );
  };

  const toggleWishlist = (id: string) => {
    const has = wishlist.includes(id);
    setWishlist((prev) => (has ? prev.filter((x) => x !== id) : [...prev, id]));
    showToast(has ? 'Dihapus dari favorit' : 'Disimpan ke favorit ❤', has ? 'info' : 'success');
  };

  /* ───────────── Checkout (server) ───────────── */

  /** Kirim pesanan ke server. Melempar error berisi pesan yang bisa ditampilkan. */
  const placeOrder = async (payload: CheckoutPayload, purchasedCartIds: string[], profile: BuyerProfile) => {
    const { order } = await api.placeOrder(payload);
    const ids = new Set(purchasedCartIds);
    setCart((prev) => prev.filter((i) => !ids.has(i.id)));
    setBuyer(profile);
    if (isAdmin) void reload();
    return order;
  };

  /* ───────────── Ulasan ───────────── */

  const addReview = async (productId: string, review: Pick<ProductReview, 'author' | 'rating' | 'variant' | 'comment'>) => {
    try {
      const { product } = await api.addReview(productId, review);
      replaceProduct(product);
      showToast('Terima kasih! Ulasanmu sudah tampil.');
      return true;
    } catch (e) {
      showToast(errMsg(e), 'error');
      return false;
    }
  };

  const deleteReview = (productId: string, reviewId: string) =>
    run(async () => replaceProduct((await api.admin.deleteReview(productId, reviewId)).product), 'Ulasan dihapus.');

  const replyReview = (productId: string, reviewId: string, reply: string) =>
    run(
      async () => replaceProduct((await api.admin.replyReview(productId, reviewId, reply)).product),
      reply.trim() ? 'Balasan penjual disimpan.' : 'Balasan dihapus.'
    );

  /* ───────────── Admin: sesi ───────────── */

  const login = async (username: string, password: string) => {
    knownOrderIds.current = null;
    applyAdminState(await api.admin.login(username, password));
  };

  const logout = async () => {
    try {
      await api.admin.logout();
    } finally {
      setIsAdmin(false);
      setOrders([]);
      knownOrderIds.current = null;
      void reload();
    }
  };

  const changeAccount = async (currentPassword: string, username: string, newPassword: string) => {
    const r = await api.admin.account(currentPassword, username, newPassword);
    setAdminUsername(r.adminUsername);
  };

  /* ───────────── Admin: produk ───────────── */

  const patchProduct = (id: string, patch: Partial<Product>) => {
    setProducts((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
    return run(async () => replaceProduct((await api.admin.patchProduct(id, patch)).product));
  };

  const saveProduct = (product: Product) =>
    run(async () => replaceProduct((await api.admin.putProduct(product)).product), `Produk "${product.name.slice(0, 40)}" disimpan.`);

  const deleteProduct = (id: string) => {
    setProducts((prev) => prev.filter((p) => p.id !== id));
    setWishlist((prev) => prev.filter((x) => x !== id));
    return run(() => api.admin.deleteProduct(id), 'Produk dihapus dari katalog.');
  };

  /* ───────────── Admin: pesanan ───────────── */

  const applyOrderResult = (r: { order: StoreOrder; products: Product[] }) => {
    setOrders((prev) => prev.map((o) => (o.id === r.order.id ? r.order : o)));
    setProducts(r.products);
  };

  const updateOrderStatus = (orderId: string, status: OrderStatus, note?: string) =>
    run(
      async () => applyOrderResult(await api.admin.patchOrder(orderId, { status, note })),
      status === 'Diproses' ? `${orderId} diproses — stok dipotong.` : `${orderId} → ${status}`
    );

  const patchOrder = (orderId: string, patch: Omit<OrderPatch, 'status'>, success?: string) =>
    run(async () => applyOrderResult(await api.admin.patchOrder(orderId, patch)), success);

  /** Catat pesanan custom dari WhatsApp. Melempar error agar form bisa menampilkannya. */
  const createManualOrder = async (payload: ManualOrderPayload) => {
    try {
      const { order } = await api.admin.createOrder(payload);
      setOrders((prev) => [order, ...prev.filter((o) => o.id !== order.id)]);
      showToast(`Pesanan ${order.id} dicatat.`);
      return order;
    } catch (e) {
      handleAuthError(e);
      throw e;
    }
  };

  const deleteOrder = (orderId: string) => {
    setOrders((prev) => prev.filter((o) => o.id !== orderId));
    return run(() => api.admin.deleteOrder(orderId), `Pesanan ${orderId} dihapus.`);
  };

  /* ───────────── Admin: voucher ───────────── */

  const saveVoucher = async (v: Voucher, originalCode?: string) => {
    const r = await api.admin.putVoucher(v, originalCode ?? v.code);
    setVouchers(r.vouchers);
    showToast(`Voucher ${v.code} disimpan.`);
  };

  const toggleVoucher = (code: string) => {
    const v = vouchers.find((x) => x.code === code);
    if (!v) return;
    return run(async () => setVouchers((await api.admin.putVoucher({ ...v, isActive: v.isActive === false }, code)).vouchers));
  };

  const deleteVoucher = (code: string) =>
    run(async () => setVouchers((await api.admin.deleteVoucher(code)).vouchers), `Voucher ${code} dihapus.`);

  /* ───────────── Admin: pengaturan & data ───────────── */

  const saveSettings = (s: StoreSettings) =>
    run(async () => setSettings((await api.admin.putSettings(s)).settings), 'Pengaturan toko disimpan.');

  /** Jalankan sinkron Jubelio sekarang; data admin diperbarui dari hasilnya */
  const jubelioSync = async () => {
    const r = await api.admin.jubelioSync();
    applyAdminState(r);
    return r.status;
  };

  const jubelioPushOrder = (orderId: string) =>
    run(async () => {
      const { order } = await api.admin.jubelioPushOrder(orderId);
      setOrders((prev) => prev.map((o) => (o.id === order.id ? order : o)));
      if (order.external?.jubelio?.error) throw new Error(`Jubelio: ${order.external.jubelio.error}`);
    }, 'Pesanan terkirim ke Jubelio.');

  const exportBackup =() => api.admin.backup();

  const importBackup = async (data: BackupData) => {
    const state = await api.admin.restore(data);
    knownOrderIds.current = null; // jangan anggap pesanan hasil impor sebagai "pesanan baru"
    applyAdminState(state);
    showToast('Data berhasil dipulihkan ke server.');
  };

  const resetAll = () =>
    run(async () => {
      knownOrderIds.current = null;
      applyAdminState(await api.admin.reset());
    }, 'Produk, pesanan & voucher dikembalikan ke data awal.');

  /** Data dari versi lama web (tersimpan di browser ini, sebelum ada server) */
  const readLegacyData = (): BackupData | null => {
    const products = readStorage<Product[] | null>(LEGACY.products, null);
    const orders = readStorage<StoreOrder[] | null>(LEGACY.orders, null);
    const legacyVouchers = readStorage<Voucher[] | null>(LEGACY.vouchers, null);
    if (!products && !orders && !legacyVouchers) return null;
    const legacySettings = readStorage<Partial<StoreSettings> & { adminPassword?: string; adminUsername?: string } | null>(
      LEGACY.settings,
      null
    );
    let cleanSettings: StoreSettings = settings;
    if (legacySettings) {
      const { adminPassword: _p, adminUsername: _u, ...rest } = legacySettings;
      void _p;
      void _u;
      cleanSettings = { ...settings, ...rest };
    }
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      products: products ?? [],
      orders: orders ?? [],
      vouchers: legacyVouchers ?? [],
      settings: cleanSettings,
    };
  };

  const clearLegacyData = () => Object.values(LEGACY).forEach((k) => localStorage.removeItem(k));

  return {
    loadState,
    loadError,
    reload,
    products,
    orders,
    vouchers,
    settings,
    cart,
    setCart,
    wishlist,
    buyer,
    isAdmin,
    adminUsername,
    toast,
    showToast,
    addToCart,
    addCustomToCart,
    updateCartQty,
    toggleWishlist,
    placeOrder,
    addReview,
    deleteReview,
    replyReview,
    login,
    logout,
    changeAccount,
    patchProduct,
    saveProduct,
    deleteProduct,
    updateOrderStatus,
    patchOrder,
    deleteOrder,
    createManualOrder,
    saveVoucher,
    toggleVoucher,
    deleteVoucher,
    saveSettings,
    exportBackup,
    jubelioSync,
    jubelioPushOrder,
    importBackup,
    resetAll,
    readLegacyData,
    clearLegacyData,
  };
}

export type Store = ReturnType<typeof useStore>;
