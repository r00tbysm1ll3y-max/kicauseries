import React, { useEffect } from 'react';
import { Heart, ShoppingCart, Trash2, X } from 'lucide-react';
import type { Product } from '../types/shop';
import { formatRupiah } from '../data/catalog';
import { ProductImage } from './ProductImage';

interface WishlistDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
  onRemove: (id: string) => void;
  onSelect: (p: Product) => void;
  onAddToCart: (p: Product) => void;
}

export const WishlistDrawer: React.FC<WishlistDrawerProps> = ({ isOpen, onClose, products, onRemove, onSelect, onAddToCart }) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Produk favorit"
        className="flex h-full w-full max-w-[400px] flex-col bg-[#F5F5F5] shadow-2xl slide-in-right"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-gray-200 bg-white px-4 py-4">
          <Heart className="h-5 w-5 fill-[#DC2626] text-[#DC2626]" />
          <h2 className="flex-1 font-display text-base font-bold text-[#1A1A1A]">Favorit Saya ({products.length})</h2>
          <button type="button" aria-label="Tutup" onClick={onClose} className="rounded-full p-1.5 text-gray-400 hover:bg-gray-100 cursor-pointer">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 space-y-2.5 overflow-y-auto p-3.5">
          {products.length === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center rounded-2xl bg-white p-6 text-center">
              <Heart className="h-14 w-14 text-gray-200" />
              <p className="mt-4 text-sm font-bold text-gray-600">Belum ada produk favorit</p>
              <p className="mt-1 text-xs text-gray-400">Tekan ikon hati di produk untuk menyimpannya di sini.</p>
            </div>
          ) : (
            products.map((p) => (
              <div key={p.id} className="flex gap-3 rounded-2xl border border-gray-100 bg-white p-3 shadow-sm">
                <button
                  type="button"
                  onClick={() => onSelect(p)}
                  className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#FAFAFA] cursor-pointer"
                >
                  <ProductImage imageUrl={p.imageUrl} visual={p.visual} alt={p.name} fallbackSize="sm" />
                </button>
                <div className="flex min-w-0 flex-1 flex-col justify-between">
                  <button
                    type="button"
                    onClick={() => onSelect(p)}
                    className="line-clamp-2 text-left text-xs font-semibold text-[#1A1A1A] hover:text-[#DC2626] cursor-pointer"
                  >
                    {p.name}
                  </button>
                  <div className="font-display text-sm font-extrabold text-[#DC2626]">{formatRupiah(p.price)}</div>
                  <div className="mt-1.5 flex gap-1.5">
                    <button
                      type="button"
                      disabled={p.stock <= 0}
                      onClick={() => onAddToCart(p)}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#DC2626] py-1.5 text-[11px] font-bold text-white hover:bg-[#B91C1C] disabled:bg-gray-200 disabled:text-gray-400 cursor-pointer"
                    >
                      <ShoppingCart className="h-3 w-3" />
                      {p.stock <= 0 ? 'Habis' : 'Keranjang'}
                    </button>
                    <button
                      type="button"
                      aria-label="Hapus dari favorit"
                      onClick={() => onRemove(p.id)}
                      className="rounded-lg border border-gray-200 px-2 text-gray-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
