import React, { useMemo, useState } from 'react';
import { ArrowUpDown, PackageCheck, SearchX, SlidersHorizontal, X, Zap } from 'lucide-react';
import type { CageCategory, Product } from '../types/shop';
import { CATEGORIES } from '../data/catalog';
import { ProductCard } from './ProductCard';

export type CatalogFilter = 'all' | 'flash' | 'ready' | 'diskon';
type SortOption = 'terkait' | 'terlaris' | 'rating' | 'termurah' | 'termahal';
type PriceRange = 'all' | 'lt100' | '100-500' | 'gt500';

const PRICE_RANGES: { id: PriceRange; label: string; test: (p: number) => boolean }[] = [
  { id: 'all', label: 'Semua Harga', test: () => true },
  { id: 'lt100', label: '< Rp100rb', test: (p) => p < 100000 },
  { id: '100-500', label: 'Rp100rb – 500rb', test: (p) => p >= 100000 && p <= 500000 },
  { id: 'gt500', label: '> Rp500rb', test: (p) => p > 500000 },
];

const PAGE_SIZE = 12;

interface CatalogSectionProps {
  products: Product[];
  searchQuery: string;
  selectedCategory: CageCategory;
  filter: CatalogFilter;
  wishlist: string[];
  onFilterChange: (f: CatalogFilter) => void;
  onCategoryChange: (c: CageCategory) => void;
  onResetAll: () => void;
  onToggleWishlist: (id: string) => void;
  onSelect: (p: Product) => void;
  onQuickAdd: (p: Product) => void;
}

export const CatalogSection: React.FC<CatalogSectionProps> = ({
  products,
  searchQuery,
  selectedCategory,
  filter,
  wishlist,
  onFilterChange,
  onCategoryChange,
  onResetAll,
  onToggleWishlist,
  onSelect,
  onQuickAdd,
}) => {
  const [sortBy, setSortBy] = useState<SortOption>('terkait');
  const [priceRange, setPriceRange] = useState<PriceRange>('all');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [showFilters, setShowFilters] = useState(false);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const terms = q.split(/\s+/).filter(Boolean);
    const range = PRICE_RANGES.find((r) => r.id === priceRange)!;
    const list = products.filter((p) => {
      if (selectedCategory !== 'Semua' && p.category !== selectedCategory) return false;
      if (filter === 'flash' && !p.isFlashSale) return false;
      if (filter === 'ready' && p.stock <= 0) return false;
      if (filter === 'diskon' && !p.discountPercent) return false;
      if (!range.test(p.price)) return false;
      if (terms.length === 0) return true;
      const hay = `${p.name} ${p.category} ${p.material} ${p.variants.join(' ')} ${p.description}`.toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
    const sorted = [...list];
    if (sortBy === 'terlaris') sorted.sort((a, b) => b.soldCount - a.soldCount);
    if (sortBy === 'rating') sorted.sort((a, b) => b.rating - a.rating);
    if (sortBy === 'termurah') sorted.sort((a, b) => a.price - b.price);
    if (sortBy === 'termahal') sorted.sort((a, b) => b.price - a.price);
    // Stok habis selalu di belakang
    return sorted.sort((a, b) => Number(a.stock <= 0) - Number(b.stock <= 0));
  }, [products, searchQuery, selectedCategory, filter, priceRange, sortBy]);

  const shown = filtered.slice(0, visibleCount);
  const activeChips: { label: string; clear: () => void }[] = [];
  if (selectedCategory !== 'Semua') activeChips.push({ label: selectedCategory, clear: () => onCategoryChange('Semua') });
  if (filter !== 'all')
    activeChips.push({
      label: filter === 'flash' ? 'Flash Sale' : filter === 'ready' ? 'Ready Stok' : 'Sedang Diskon',
      clear: () => onFilterChange('all'),
    });
  if (priceRange !== 'all')
    activeChips.push({
      label: PRICE_RANGES.find((r) => r.id === priceRange)!.label,
      clear: () => setPriceRange('all'),
    });

  return (
    <section id="katalog-section" className="mx-auto mt-5 max-w-7xl scroll-mt-28 px-4 sm:px-6">
      <div className="ks-panel p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3 border-b border-[#EBEBEB] pb-4">
          <div>
            <h2 className="section-title">Rekomendasi Untukmu</h2>
            <p className="mt-1 text-xs text-gray-500">
              {searchQuery ? (
                <>
                  Hasil untuk "<strong className="text-[#141414]">{searchQuery}</strong>" ·{' '}
                </>
              ) : null}
              {filtered.length} produk ditemukan
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="mr-1 hidden items-center gap-1 text-gray-400 sm:inline-flex">
              <ArrowUpDown className="h-3.5 w-3.5" />
              Urutkan:
            </span>
            {(
              [
                { id: 'terkait', label: 'Terkait' },
                { id: 'terlaris', label: 'Terlaris' },
                { id: 'rating', label: 'Rating' },
                { id: 'termurah', label: 'Termurah' },
                { id: 'termahal', label: 'Termahal' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSortBy(opt.id)}
                className={`rounded-xl px-3 py-1.5 font-semibold transition-all cursor-pointer ${
                  sortBy === opt.id ? 'bg-[#DC2626] text-white shadow-sm' : 'bg-[#F5F5F5] text-gray-600 hover:bg-gray-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setShowFilters((s) => !s)}
              className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 font-semibold transition-all cursor-pointer ${
                showFilters ? 'bg-[#141414] text-white' : 'bg-[#F5F5F5] text-gray-700 hover:bg-gray-200'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Filter
            </button>
          </div>
        </div>

        {/* Quick filters */}
        <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1 text-xs">
          {(
            [
              { id: 'all', label: 'Semua', icon: null },
              { id: 'ready', label: 'Ready Stok', icon: <PackageCheck className="h-3.5 w-3.5" /> },
              { id: 'flash', label: 'Flash Sale', icon: <Zap className="h-3.5 w-3.5" /> },
              { id: 'diskon', label: 'Sedang Diskon', icon: null },
            ] as const
          )
            .filter(
              (f) =>
                (f.id !== 'flash' || products.some((p) => p.isFlashSale) || filter === 'flash') &&
                (f.id !== 'diskon' || products.some((p) => p.discountPercent) || filter === 'diskon')
            )
            .map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => onFilterChange(f.id)}
              className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-3 py-1.5 font-semibold transition-colors cursor-pointer ${
                filter === f.id
                  ? 'border-[#DC2626] bg-[#FEF2F2] text-[#DC2626]'
                  : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300'
              }`}
            >
              {f.icon}
              {f.label}
            </button>
          ))}
        </div>

        {showFilters && (
          <div className="mb-4 grid grid-cols-1 gap-4 rounded-2xl border border-gray-100 bg-gray-50 p-4 text-xs sm:grid-cols-2 fade-up">
            <div>
              <div className="mb-2 font-bold text-gray-500 uppercase tracking-wider">Kategori</div>
              <div className="flex flex-wrap gap-1.5">
                {CATEGORIES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onCategoryChange(c.id as CageCategory)}
                    className={`rounded-lg border px-2.5 py-1 font-semibold cursor-pointer ${
                      selectedCategory === c.id
                        ? 'border-[#DC2626] bg-white text-[#DC2626]'
                        : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="mb-2 font-bold text-gray-500 uppercase tracking-wider">Rentang Harga</div>
              <div className="flex flex-wrap gap-1.5">
                {PRICE_RANGES.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setPriceRange(r.id)}
                    className={`rounded-lg border px-2.5 py-1 font-semibold cursor-pointer ${
                      priceRange === r.id
                        ? 'border-[#DC2626] bg-white text-[#DC2626]'
                        : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeChips.length > 0 && (
          <div className="mb-4 flex flex-wrap items-center gap-1.5 text-[11px]">
            {activeChips.map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={chip.clear}
                className="inline-flex items-center gap-1 rounded-full bg-[#141414] px-2.5 py-1 font-semibold text-white hover:bg-[#DC2626] cursor-pointer"
              >
                {chip.label}
                <X className="h-3 w-3" />
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setPriceRange('all');
                onResetAll();
              }}
              className="px-2 font-semibold text-[#DC2626] hover:underline cursor-pointer"
            >
              Hapus semua filter
            </button>
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="py-14 text-center">
            <SearchX className="mx-auto h-12 w-12 text-gray-200" />
            <p className="mt-3 text-sm font-semibold text-gray-600">Produk yang kamu cari tidak ditemukan.</p>
            <p className="mt-1 text-xs text-gray-400">Coba kata kunci lain, atau pesan desain custom sesuai keinginan.</p>
            <button
              type="button"
              onClick={() => {
                setPriceRange('all');
                onResetAll();
              }}
              className="btn-primary mt-4"
            >
              Tampilkan Semua Produk
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:gap-4">
              {shown.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  isWishlisted={wishlist.includes(product.id)}
                  onToggleWishlist={onToggleWishlist}
                  onSelect={onSelect}
                  onQuickAdd={onQuickAdd}
                />
              ))}
            </div>
            {filtered.length > visibleCount && (
              <div className="mt-6 text-center">
                <button
                  type="button"
                  onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                  className="btn-outline px-10"
                >
                  Muat Lebih Banyak ({filtered.length - visibleCount} lagi)
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
};
