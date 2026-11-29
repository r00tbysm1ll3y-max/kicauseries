import React, { useEffect, useState } from 'react';
import { Zap, ShoppingCart, Flame, ChevronRight } from 'lucide-react';
import type { Product } from '../types/shop';
import { formatRupiah } from '../data/catalog';
import { ProductImage } from './ProductImage';

interface FlashSaleStripProps {
  products: Product[];
  onSelectProduct: (product: Product) => void;
  onQuickAdd: (product: Product) => void;
  onViewAll: () => void;
}

export const FlashSaleStrip: React.FC<FlashSaleStripProps> = ({
  products,
  onSelectProduct,
  onQuickAdd,
  onViewAll,
}) => {
  const [secondsLeft, setSecondsLeft] = useState(2 * 3600 + 18 * 60 + 45);

  useEffect(() => {
    const interval = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 2 * 3600));
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const hours = String(Math.floor(secondsLeft / 3600)).padStart(2, '0');
  const mins  = String(Math.floor((secondsLeft % 3600) / 60)).padStart(2, '0');
  const secs  = String(secondsLeft % 60).padStart(2, '0');

  if (products.length === 0) return null;

  return (
    <section id="flash-sale" className="mx-auto mt-5 max-w-7xl px-4 sm:px-6">
      <div className="ks-panel">
        {/* Header bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EBEBEB] px-5 py-4">
          <div className="flex items-center gap-4">
            {/* Flash Sale Title */}
            <div className="flex items-center gap-1 font-display text-xl font-black tracking-tight text-[#DC2626]">
              <span>F</span>
              <Zap className="h-5 w-5 fill-[#DC2626]" />
              <span>ASH SALE</span>
            </div>

            {/* Separator */}
            <div className="h-5 w-px bg-gray-200 hidden sm:block" />

            {/* Countdown */}
            <div className="flex items-center gap-1.5 text-xs font-bold">
              <span className="text-[11px] text-gray-500 font-medium hidden sm:inline">Berakhir dalam</span>
              {[hours, mins, secs].map((unit, i) => (
                <React.Fragment key={i}>
                  <span className="rounded-lg bg-[#1A1A1A] px-2.5 py-1.5 text-white tabular-nums min-w-[32px] text-center">
                    {unit}
                  </span>
                  {i < 2 && <span className="text-[#DC2626] font-black text-base">:</span>}
                </React.Fragment>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={onViewAll}
            className="flex items-center gap-1 text-xs font-semibold text-[#DC2626] hover:underline cursor-pointer"
          >
            Lihat Semua <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Products */}
        <div className="grid grid-cols-2 divide-x divide-y divide-[#F5F5F5] sm:grid-cols-4">
          {products.slice(0, 8).map((product) => {
            const progress = product.flashStockPercent ?? 75;
            return (
              <div
                key={product.id}
                className="group relative flex flex-col bg-white p-4 transition-all hover:z-10 hover:shadow-lg hover:bg-[#FFFBFA]"
              >
                {/* Discount badge */}
                {product.discountPercent && (
                  <div className="absolute right-2.5 top-2.5 z-10 rounded-lg bg-[#FFE97A] px-2 py-0.5 text-[11px] font-extrabold text-[#DC2626] shadow-sm">
                    -{product.discountPercent}%
                  </div>
                )}

                {/* Image */}
                <button
                  type="button"
                  onClick={() => onSelectProduct(product)}
                  className={`flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl border border-[#F0F0F0] bg-[#FAFAFA] cursor-pointer`}
                >
                  <ProductImage
                    imageUrl={product.imageUrl}
                    visual={product.visual}
                    alt={product.name}
                    className="h-full w-full transition-transform duration-300 group-hover:scale-105"
                  />
                </button>

                {/* Name */}
                <button
                  type="button"
                  onClick={() => onSelectProduct(product)}
                  className="mt-3 line-clamp-2 min-h-[2.2rem] text-left text-xs font-semibold text-[#1A1A1A] hover:text-[#DC2626] transition-colors cursor-pointer leading-snug"
                >
                  {product.name}
                </button>

                <div className="mt-auto pt-1.5">
                  {/* Price */}
                  <div className="font-display text-[15px] font-extrabold text-[#DC2626]">
                    {formatRupiah(product.price)}
                  </div>

                  {/* Stock bar */}
                  <div className="relative mt-2.5 h-5 w-full overflow-hidden rounded-full bg-orange-100">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#FF7337] to-[#DC2626] transition-all duration-700"
                      style={{ width: `${progress}%` }}
                    />
                    <div className="absolute inset-0 flex items-center justify-center gap-1 text-[10px] font-bold text-white drop-shadow">
                      <Flame className="h-3 w-3 fill-yellow-200 text-yellow-200" />
                      {progress >= 85 ? 'SEGERA HABIS' : `TERJUAL ${progress}%`}
                    </div>
                  </div>

                  {/* CTA */}
                  <button
                    type="button"
                    disabled={product.stock <= 0}
                    onClick={() => onQuickAdd(product)}
                    className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#DC2626] bg-[#FEF2F2] py-2 text-xs font-bold text-[#DC2626] hover:bg-[#DC2626] hover:text-white active:scale-95 disabled:cursor-not-allowed disabled:border-gray-200 disabled:bg-gray-100 disabled:text-gray-400 transition-all cursor-pointer"
                  >
                    <ShoppingCart className="h-3.5 w-3.5" />
                    {product.stock <= 0 ? 'Habis' : '+ Keranjang'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
