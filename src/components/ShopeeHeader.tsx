import React, { useState } from 'react';
import {
  Search,
  ShoppingCart,
  Palette,
  Heart,
  ShieldCheck,
  Truck,
  HelpCircle,
  Sparkles,
  Store,
  X,
  MessageCircle,
  Megaphone,
} from 'lucide-react';
import type { StoreSettings } from '../types/shop';
import { waLink } from '../lib/utils';

interface ShopeeHeaderProps {
  settings: StoreSettings;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onSearchSubmit: () => void;
  cartCount: number;
  wishlistCount: number;
  isAdminLoggedIn: boolean;
  onOpenCart: () => void;
  onOpenWishlist: () => void;
  onScrollToCustom: () => void;
  onQuickTag: (tag: string) => void;
  onOpenAdmin: () => void;
}

const POPULAR_TAGS = ['Helopet', 'Kerodong', 'Plafon Akrilik', 'Murai', 'Lovebird', 'Jersey'];

export const ShopeeHeader: React.FC<ShopeeHeaderProps> = ({
  settings,
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  cartCount,
  wishlistCount,
  isAdminLoggedIn,
  onOpenCart,
  onOpenWishlist,
  onScrollToCustom,
  onQuickTag,
  onOpenAdmin,
}) => {
  const [hideAnnouncement, setHideAnnouncement] = useState(false);
  const [first, ...rest] = settings.storeName.split(' ');

  return (
    <>
      {settings.showAnnouncement && settings.announcement && !hideAnnouncement && (
        <div className="relative bg-[#FACC15] text-[#141414]">
          <div className="mx-auto flex max-w-7xl items-center justify-center gap-2 px-10 py-1.5 text-center text-[11px] font-bold sm:text-xs">
            <Megaphone className="hidden h-3.5 w-3.5 shrink-0 sm:block" />
            <span className="line-clamp-1">{settings.announcement}</span>
          </div>
          <button
            type="button"
            aria-label="Tutup pengumuman"
            onClick={() => setHideAnnouncement(true)}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 hover:bg-black/10 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <header className="sticky top-0 z-40 shopee-gradient text-white" style={{ boxShadow: '0 2px 12px rgba(0,0,0,0.18)' }}>
        {/* Top Utility Bar */}
        <div className="border-b border-white/10 bg-black/10 text-[11px]">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-1.5 sm:px-6">
            <div className="flex min-w-0 items-center gap-4">
              <span className="inline-flex items-center gap-1.5 truncate font-semibold">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-yellow-300" />
                <span className="truncate">Garansi Packing Kayu 100% Aman</span>
              </span>
              <span className="hidden items-center gap-1.5 text-white/80 md:inline-flex">
                <Truck className="h-3.5 w-3.5" />
                Pengiriman Seluruh Indonesia
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <a
                href={waLink(settings.whatsapp, `Halo ${settings.storeName}, saya mau tanya produk.`)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-white/90 hover:text-white"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>Chat Admin</span>
              </a>
              <button
                type="button"
                onClick={onScrollToCustom}
                className="hidden items-center gap-1 font-semibold text-yellow-200 hover:text-white transition-colors cursor-pointer sm:inline-flex"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Sangkar Custom
              </button>
              <a href="#bantuan" className="hidden items-center gap-1 text-white/80 hover:text-white lg:inline-flex">
                <HelpCircle className="h-3.5 w-3.5" />
                Bantuan
              </a>
              {/* Seller Centre hanya muncul bila admin sedang login (pembeli tidak melihatnya) */}
              {isAdminLoggedIn && (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="inline-flex items-center gap-1.5 rounded-full bg-yellow-400/20 px-3 py-0.5 text-[11px] font-bold text-white ring-1 ring-yellow-300/50 hover:bg-yellow-400/30 cursor-pointer"
                >
                  <Store className="h-3 w-3 text-yellow-200" />
                  <span className="hidden sm:inline">Seller Centre</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Main Header Row */}
        <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6">
          <div className="flex items-start gap-3 sm:gap-6">
            <a href="#top" className="flex h-11 shrink-0 items-center gap-3 group">
              <img
                src="/logo-kicau-series.png"
                alt={settings.storeName}
                className="h-10 w-10 rounded-full object-cover ring-2 ring-red-500/80 shadow-md transition-transform group-hover:scale-105 sm:h-11 sm:w-11"
              />
              <div className="hidden leading-tight sm:block">
                <div className="font-display text-lg font-extrabold tracking-tight text-white sm:text-xl">
                  {first} <span className="text-red-400">{rest.slice(0, 1).join(' ')}</span>
                </div>
                <div className="text-[10px] font-semibold tracking-widest text-white/75 uppercase">
                  {rest.slice(1).join(' ') || 'Store'} · {settings.address.split(',')[0].replace('Kab. ', '')}
                </div>
              </div>
            </a>

            <div className="min-w-0 flex-1">
              <form
                role="search"
                onSubmit={(e) => {
                  e.preventDefault();
                  onSearchSubmit();
                }}
                className="flex h-11 items-center rounded-xl bg-white p-1 shadow-sm ring-2 ring-transparent focus-within:ring-yellow-300 transition-all"
              >
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="Cari sangkar, kerodong, plafon…"
                  aria-label="Cari produk"
                  className="w-full min-w-0 bg-transparent px-3 py-1.5 text-sm text-gray-800 placeholder:text-gray-400 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => onSearchChange('')}
                    aria-label="Hapus pencarian"
                    className="px-2 text-gray-400 hover:text-gray-600 cursor-pointer shrink-0"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="submit"
                  aria-label="Cari produk"
                  className="flex h-9 w-11 shrink-0 items-center justify-center rounded-lg bg-[#DC2626] text-white hover:bg-[#B91C1C] transition-colors cursor-pointer sm:w-12"
                >
                  <Search className="h-4 w-4" />
                </button>
              </form>

              <div className="mt-1.5 hidden flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-white/85 md:flex">
                <span className="font-medium text-white/60">Populer:</span>
                {POPULAR_TAGS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => onQuickTag(tag)}
                    className="hover:text-yellow-200 hover:underline transition-colors cursor-pointer"
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex h-11 shrink-0 items-center gap-0.5 sm:gap-2">
              <button
                type="button"
                onClick={onScrollToCustom}
                className="hidden h-10 items-center gap-1.5 rounded-xl border border-white/30 bg-white/12 px-3.5 text-xs font-bold text-white backdrop-blur hover:bg-white/22 transition-colors lg:inline-flex cursor-pointer"
              >
                <Palette className="h-4 w-4 text-yellow-200" />
                Pesan Custom
              </button>

              <button
                type="button"
                onClick={onOpenWishlist}
                aria-label="Buka favorit"
                className="relative flex h-10 w-10 items-center justify-center rounded-full hover:bg-white/15 transition-colors cursor-pointer"
              >
                <Heart className="h-5 w-5" />
                {wishlistCount > 0 && (
                  <span className="absolute right-0.5 top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-white px-1 text-[10px] font-black text-[#DC2626]">
                    {wishlistCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={onOpenCart}
                aria-label="Buka keranjang"
                className="relative flex h-10 w-10 items-center justify-center rounded-full hover:bg-white/15 transition-colors cursor-pointer"
              >
                <ShoppingCart className="h-5 w-5" />
                {cartCount > 0 && (
                  <span className="absolute right-0 top-0 flex h-5 min-w-[20px] items-center justify-center rounded-full border-2 border-[#DC2626] bg-white px-1 text-[11px] font-black text-[#DC2626]">
                    {cartCount > 99 ? '99+' : cartCount}
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>
      </header>
    </>
  );
};
