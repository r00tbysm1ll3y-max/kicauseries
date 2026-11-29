import React from 'react';
import { Star, MapPin, Heart, ShoppingCart, Package } from 'lucide-react';
import type { Product } from '../types/shop';
import { formatRupiah } from '../data/catalog';
import { ProductImage } from './ProductImage';

const CAGE_CATEGORIES: Product['category'][] = ['Helopet & Pleci', 'Murai Batu', 'Kotak / Kacer', 'Lovebird'];

interface ProductCardProps {
  product: Product;
  isWishlisted: boolean;
  onToggleWishlist: (id: string) => void;
  onSelect: (product: Product) => void;
  onQuickAdd: (product: Product) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  isWishlisted,
  onToggleWishlist,
  onSelect,
  onQuickAdd,
}) => {
  const badgeCls =
    product.badge === 'Mall'
      ? 'bg-[#D0011B]'
      : product.badge === 'Star+'
        ? 'bg-[#DC2626]'
        : product.badge === 'Lomba'
          ? 'bg-amber-600'
          : 'bg-emerald-600';

  const stockStatus =
    product.stock === 0 ? 'out' : product.stock <= 5 ? 'low' : 'ok';

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl bg-white border border-[#EBEBEB] shadow-[0_1px_4px_rgba(0,0,0,0.06)] transition-all duration-200 hover:shadow-[0_6px_24px_rgba(238,77,45,0.12)] hover:-translate-y-0.5 hover:border-orange-200">
      {/* Image + badge area */}
      <div className="relative overflow-hidden bg-[#F9F9F9]">
        {/* Badge */}
        {product.badge && (
          <span className={`absolute left-0 top-3 z-10 ${badgeCls} rounded-r-full px-2.5 py-0.5 text-[10px] font-bold text-white tracking-wide shadow`}>
            {product.badge}
          </span>
        )}

        {/* Discount tag */}
        {product.discountPercent && (
          <span className="absolute right-2 top-2 z-10 rounded-lg bg-[#FFE97A] px-2 py-0.5 text-[11px] font-extrabold text-[#DC2626] shadow-sm">
            -{product.discountPercent}%
          </span>
        )}

        {/* Wishlist */}
        <button
          type="button"
          onClick={() => onToggleWishlist(product.id)}
          aria-label="Simpan ke favorit"
          className="absolute bottom-2.5 right-2.5 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-white/90 shadow-sm backdrop-blur text-gray-400 hover:text-[#DC2626] transition-all hover:scale-110 cursor-pointer"
        >
          <Heart className={`h-4 w-4 transition-all ${isWishlisted ? 'fill-[#DC2626] text-[#DC2626] scale-110' : ''}`} />
        </button>

        {/* Product visual */}
        <button
          type="button"
          onClick={() => onSelect(product)}
          className={`flex aspect-square w-full items-center justify-center overflow-hidden cursor-pointer`}
        >
          <ProductImage
            imageUrl={product.imageUrl}
            visual={product.visual}
            alt={product.name}
            className="h-full w-full transition-transform duration-300 group-hover:scale-105"
          />
        </button>
        {product.isPreorder && (
          <span className="absolute bottom-2.5 left-2.5 z-10 rounded-md bg-[#141414]/85 px-2 py-0.5 text-[10px] font-bold text-white">
            Pre-Order
          </span>
        )}
      </div>

      {/* Content */}
      <div className="flex flex-1 flex-col p-3.5">
        {/* Name */}
        <button
          type="button"
          onClick={() => onSelect(product)}
          className="line-clamp-2 min-h-[2.4rem] text-left text-xs font-semibold leading-snug text-[#1A1A1A] hover:text-[#DC2626] transition-colors cursor-pointer sm:text-[13px]"
        >
          {product.name}
        </button>

        {/* Promo tags */}
        {CAGE_CATEGORIES.includes(product.category) && (
          <div className="mt-2 flex flex-wrap gap-1">
            <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-px text-[9px] font-bold text-amber-800 uppercase tracking-wide">
              Packing Kayu
            </span>
          </div>
        )}

        {/* Bottom aligned price + meta + CTA */}
        <div className="mt-auto pt-2.5">
          {/* Price */}
          <div className="flex items-baseline gap-1.5">
            <span className="font-display text-sm font-extrabold text-[#DC2626] sm:text-[15px]">
              {formatRupiah(product.price)}
            </span>
            {product.originalPrice && (
              <span className="text-[11px] text-gray-400 line-through">
                {formatRupiah(product.originalPrice)}
              </span>
            )}
          </div>

          {/* Rating + sold */}
          <div className="mt-1.5 flex items-center justify-between text-[11px] text-gray-500">
            <span className="inline-flex items-center gap-0.5">
              <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
              <span className="font-semibold text-gray-700">{product.rating}</span>
              <span className="ml-1 text-gray-400">{product.soldLabel}</span>
            </span>
          </div>

          <div className="mt-1 flex items-center justify-between text-[10px]">
            <span className="inline-flex items-center gap-0.5 text-gray-400 truncate">
              <MapPin className="h-3 w-3 shrink-0" />
              {product.location}
            </span>
            <span
              className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-bold ${
                stockStatus === 'out'
                  ? 'stock-out'
                  : stockStatus === 'low'
                    ? 'stock-low'
                    : 'stock-ok'
              }`}
            >
              <Package className="h-2.5 w-2.5" />
              {product.stock === 0 ? 'Habis' : stockStatus === 'low' ? 'Sisa sedikit' : 'Ready'}
            </span>
          </div>

          {/* CTA */}
          <button
            type="button"
            disabled={product.stock === 0}
            onClick={() => onQuickAdd(product)}
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#DC2626] py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#B91C1C] active:scale-95 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-400 transition-all cursor-pointer"
          >
            <ShoppingCart className="h-3.5 w-3.5" />
            {product.stock === 0 ? 'Stok Habis' : '+ Keranjang'}
          </button>
        </div>
      </div>
    </article>
  );
};
