import { useEffect, useMemo, useState } from 'react';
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
  const [activeProduct, setActiveProduct] = useState<Product | null>(null);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isWishlistOpen, setIsWishlistOpen] = useState(false);

  // Sinkronkan URL #admin agar Seller Centre bisa di-bookmark
  useEffect(() => {
    const wanted = viewMode === 'admin' ? '#admin' : '';
    if (window.location.hash !== wanted) {
      history.replaceState(null, '', wanted || window.location.pathname + window.location.search);
    }
    if (store.loadState === 'ready' && viewMode === 'admin' && !isAdmin) {
      setViewMode('store');
      setIsLoginOpen(true);
    }
  }, [viewMode, isAdmin, store.loadState]);

  // Mengetik #admin di alamat browser langsung membuka Seller Centre
  useEffect(() => {
    const onHash = () => setViewMode(window.location.hash === '#admin' ? 'admin' : 'store');
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    document.title =
      viewMode === 'admin' ? `Seller Centre — ${settings.storeName}` : `${settings.storeName} — ${settings.tagline}`;
  }, [viewMode, settings.storeName, settings.tagline]);

  const visibleProducts = useMemo(() => products.filter((p) => !p.isHidden), [products]);
  const flashSaleProducts = useMemo(() => visibleProducts.filter((p) => p.isFlashSale), [visibleProducts]);

  // Produk yang sedang dibuka di modal selalu mengikuti data terbaru (stok/ulasan)
  const liveActiveProduct = activeProduct ? (products.find((p) => p.id === activeProduct.id) ?? null) : null;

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
            onSelectProduct={setActiveProduct}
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
            onSelect={setActiveProduct}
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
          onClose={() => setActiveProduct(null)}
          onSelectProduct={setActiveProduct}
          onAddToCart={(p, v, q) => store.addToCart(p, v, q)}
          onBuyNow={(p, v, q) => {
            if (store.addToCart(p, v, q, true)) {
              setActiveProduct(null);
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
            setActiveProduct(p);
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
