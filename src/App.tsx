import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CageCategory, Product } from './types/shop';
import { useStore } from './store/useStore';
import { ShopeeHeader } from './components/ShopeeHeader';
import { HeroBanner } from './components/HeroBanner';
import { FlashSaleStrip } from './components/FlashSaleStrip';
import { CustomOrderSection } from './components/CustomOrderSection';
import { CatalogSection, type CatalogFilter } from './components/CatalogSection';
import { ProductModal } from './components/ProductModal';
import { CartDrawer } from './components/CartDrawer';
import { WishlistDrawer } from './components/WishlistDrawer';
import { StoreFooter } from './components/StoreFooter';
import { FloatingActions } from './components/FloatingActions';
import { AdminLoginModal } from './components/AdminLoginModal';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { ConfirmProvider } from './components/ui/ConfirmProvider';
import { Toast } from './components/ui/Toast';
import { productIdFromPath, productPath } from './lib/product';

const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });

export function App() {
  const store = useStore();
  const { products, settings, cart, wishlist, isAdmin } = store;

  const [viewMode, setViewMode] = useState<'store' | 'admin'>(() =>
    window.location.hash === '#admin' ? 'admin' : 'store'
  );
  const [isLoginOpen, setIsLoginOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<CageCategory>('Semua');
  const [catalogFilter, setCatalogFilter] = useState<CatalogFilter>('all');
  // Produk yang dibuka mengikuti alamat /produk/<id>/<nama> (bisa dibagikan & dibuka langsung)
  const [activeId, setActiveId] = useState<string | null>(() => productIdFromPath(window.location.pathname));
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isWishlistOpen, setIsWishlistOpen] = useState(false);

  // Sinkronkan URL #admin agar Seller Centre bisa di-bookmark
  useEffect(() => {
    const wanted = viewMode === 'admin' ? '#admin' : '';
    if (window.location.hash !== wanted) {
      history.replaceState(null, '', wanted ? '/#admin' : window.location.pathname + window.location.search);
    }
    if (store.loadState === 'ready' && viewMode === 'admin' && !isAdmin) {
      setViewMode('store');
      setIsLoginOpen(true);
    }
  }, [viewMode, isAdmin, store.loadState]);

  // Tombol Kembali/Maju browser: buka/tutup produk sesuai alamat
  useEffect(() => {
    const onPop = () => setActiveId(productIdFromPath(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Mengetik #admin di alamat browser langsung membuka Seller Centre
  useEffect(() => {
    const onHash = () => setViewMode(window.location.hash === '#admin' ? 'admin' : 'store');
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);



  const visibleProducts = useMemo(() => products.filter((p) => !p.isHidden), [products]);
  const flashSaleProducts = useMemo(() => visibleProducts.filter((p) => p.isFlashSale), [visibleProducts]);

  // Produk yang sedang dibuka di modal selalu mengikuti data terbaru (stok/ulasan)
  const liveActiveProduct = activeId ? (visibleProducts.find((p) => p.id === activeId) ?? null) : null;

  const openProduct = useCallback((p: Product) => {
    const path = productPath(p);
    if (window.location.pathname !== path) {
      // Sudah di halaman produk (pindah ke produk terkait) → ganti alamat; dari katalog → tambah riwayat
      if (productIdFromPath(window.location.pathname)) history.replaceState(history.state, '', path);
      else history.pushState({ ksProduct: true }, '', path);
    }
    setActiveId(p.id);
  }, []);

  const closeProduct = useCallback(() => {
    setActiveId(null);
    if (!productIdFromPath(window.location.pathname)) return;
    // Dibuka dari katalog → kembali di riwayat; dibuka dari link langsung → ganti ke beranda
    if ((history.state as { ksProduct?: boolean } | null)?.ksProduct) history.back();
    else history.replaceState(null, '', '/');
  }, []);

  // Link produk yang sudah tidak ada / diarsipkan
  const missingProduct = store.loadState === 'ready' && activeId !== null && !liveActiveProduct;
  const { showToast } = store;
  useEffect(() => {
    if (!missingProduct) return;
    setActiveId(null);
    history.replaceState(null, '', '/');
    showToast('Produk tidak ditemukan atau sudah tidak dijual.', 'info');
  }, [missingProduct, showToast]);

  useEffect(() => {
    document.title =
      viewMode === 'admin'
        ? `Seller Centre — ${settings.storeName}`
        : liveActiveProduct
          ? `${liveActiveProduct.name} — ${settings.storeName}`
          : `${settings.storeName} — ${settings.tagline}`;
  }, [viewMode, settings.storeName, settings.tagline, liveActiveProduct]);

  const totalCartItems = cart.reduce((s, i) => s + i.quantity, 0);

  const openAdmin = () => {
    if (isAdmin) setViewMode('admin');
    else setIsLoginOpen(true);
  };

  if (store.loadState !== 'ready') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#F5F5F5] p-6 text-center">
        <img src="/logo-kicau-series.png" alt="" className="h-16 w-16 rounded-full ring-2 ring-[#DC2626]" />
        {store.loadState === 'loading' ? (
          <>
            <div className="h-1.5 w-40 overflow-hidden rounded-full bg-gray-200">
              <div className="h-full w-1/2 animate-pulse rounded-full bg-[#DC2626]" />
            </div>
            <p className="text-xs text-gray-500">Memuat toko…</p>
          </>
        ) : (
          <>
            <p className="max-w-sm text-sm font-semibold text-gray-700">Toko belum bisa dimuat.</p>
            <p className="max-w-sm text-xs text-gray-500">{store.loadError}</p>
            <button type="button" onClick={() => void store.reload()} className="btn-primary">
              Coba Lagi
            </button>
          </>
        )}
      </div>
    );
  }

  if (viewMode === 'admin' && isAdmin) {
    return (
      <ConfirmProvider>
        <AdminDashboard
          store={store}
          onBackToStore={() => setViewMode('store')}
          onLogout={() => {
            void store.logout();
            setViewMode('store');
            store.showToast('Berhasil keluar dari Seller Centre.', 'info');
          }}
        />
        <Toast toast={store.toast} />
      </ConfirmProvider>
    );
  }

  return (
    <ConfirmProvider>
      <div id="top" className="min-h-screen bg-[#F5F5F5] text-[#222222]">
        <ShopeeHeader
          settings={settings}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onSearchSubmit={() => scrollTo('katalog-section')}
          cartCount={totalCartItems}
          wishlistCount={visibleProducts.filter((p) => wishlist.includes(p.id)).length}
          isAdminLoggedIn={isAdmin}
          onOpenCart={() => setIsCartOpen(true)}
          onOpenWishlist={() => setIsWishlistOpen(true)}
          onScrollToCustom={() => scrollTo('custom-studio')}
          onQuickTag={(tag) => {
            setSearchQuery(tag);
            scrollTo('katalog-section');
          }}
          onOpenAdmin={openAdmin}
        />

        <main className="pb-12">
          <HeroBanner
            selectedCategory={selectedCategory}
            onSelectCategory={(cat) => {
              setSelectedCategory(cat);
              scrollTo('katalog-section');
            }}
            onScrollToCustom={() => scrollTo('custom-studio')}
            onScrollToCatalog={() => scrollTo('katalog-section')}
          />

          <FlashSaleStrip
            products={flashSaleProducts}
            onSelectProduct={openProduct}
            onQuickAdd={(p) => store.addToCart(p)}
            onViewAll={() => {
              setCatalogFilter('flash');
              setSelectedCategory('Semua');
              setSearchQuery('');
              scrollTo('katalog-section');
            }}
          />

          <CustomOrderSection whatsapp={settings.whatsapp} storeName={settings.storeName} />

          <CatalogSection
            products={visibleProducts}
            searchQuery={searchQuery}
            selectedCategory={selectedCategory}
            filter={catalogFilter}
            wishlist={wishlist}
            onFilterChange={setCatalogFilter}
            onCategoryChange={setSelectedCategory}
            onResetAll={() => {
              setSearchQuery('');
              setSelectedCategory('Semua');
              setCatalogFilter('all');
            }}
            onToggleWishlist={store.toggleWishlist}
            onSelect={openProduct}
            onQuickAdd={(p) => store.addToCart(p)}
          />
        </main>

        <StoreFooter settings={settings} onOpenAdmin={openAdmin} />

        <FloatingActions whatsapp={settings.whatsapp} storeName={settings.storeName} />

        <ProductModal
          key={liveActiveProduct?.id ?? 'none'}
          product={liveActiveProduct}
          relatedProducts={visibleProducts}
          isWishlisted={liveActiveProduct ? wishlist.includes(liveActiveProduct.id) : false}
          whatsapp={settings.whatsapp}
          onToggleWishlist={store.toggleWishlist}
          onClose={closeProduct}
          onSelectProduct={openProduct}
          onAddToCart={(p, v, q) => store.addToCart(p, v, q)}
          onBuyNow={(p, v, q) => {
            if (store.addToCart(p, v, q, true)) {
              closeProduct();
              setIsCartOpen(true);
            }
          }}
          onAddReview={store.addReview}
        />

        <CartDrawer
          isOpen={isCartOpen}
          onClose={() => setIsCartOpen(false)}
          store={store}
        />

        <WishlistDrawer
          isOpen={isWishlistOpen}
          onClose={() => setIsWishlistOpen(false)}
          products={visibleProducts.filter((p) => wishlist.includes(p.id))}
          onRemove={store.toggleWishlist}
          onSelect={(p) => {
            setIsWishlistOpen(false);
            openProduct(p);
          }}
          onAddToCart={(p) => store.addToCart(p)}
        />

        <AdminLoginModal
          isOpen={isLoginOpen}
          settings={settings}
          onLogin={store.login}
          onClose={() => setIsLoginOpen(false)}
          onLoginSuccess={() => {
            setIsLoginOpen(false);
            setViewMode('admin');
            store.showToast(`Selamat datang di ${settings.storeName} Seller Centre!`);
          }}
        />

        <Toast toast={store.toast} />
      </div>
    </ConfirmProvider>
  );
}

export default App;
