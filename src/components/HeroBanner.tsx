import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Palette,
  Award,
  PackageCheck,
  Sparkles,
  LayoutGrid,
  Feather,
  Crown,
  Box,
  Layers,
  Shirt,
  CircleDot,
} from 'lucide-react';
import { CATEGORIES } from '../data/catalog';
import type { CageCategory } from '../types/shop';
import { BirdcageVisual } from './BirdcageVisual';

interface HeroBannerProps {
  selectedCategory: CageCategory;
  onSelectCategory: (cat: CageCategory) => void;
  onScrollToCustom: () => void;
  onScrollToCatalog: () => void;
}

const SLIDES = [
  {
    id: 'slide-1',
    badge: 'KICAU SERIES STORE • TULUNGAGUNG',
    title: 'Sangkar Helopet, Kapsul, Murai & Kotak Langsung dari Pengrajin',
    subtitle:
      'Ruji presisi, finishing full pernis, dikirim aman dengan packing kayu ke seluruh Indonesia.',
    cta: 'Lihat Katalog',
    bg: 'from-[#111111] via-[#261113] to-[#DC2626]',
    action: 'catalog' as const,
  },
  {
    id: 'slide-2',
    badge: 'SANGKAR CUSTOM',
    title: 'Pesan Sangkar Custom Sesuai Keinginanmu',
    subtitle:
      'Ceritakan model, ukuran, warna & ukiran nama tim — konsultasi gratis langsung dengan admin via WhatsApp.',
    cta: 'Konsultasi Custom',
    bg: 'from-[#18181B] via-[#27272A] to-[#991B1B]',
    action: 'custom' as const,
  },
  {
    id: 'slide-3',
    badge: 'JERSEY & KERODONG',
    title: 'Jersey, Kaos & Kerodong Printing Khas Kicau Mania',
    subtitle:
      'Bahan adem, sablon awet — dari Murai, Sogon, Konin sampai Cucak Ijo.',
    cta: 'Lihat Katalog',
    bg: 'from-[#7F1D1D] via-[#B91C1C] to-[#111111]',
    action: 'catalog' as const,
  },
];

const getCategoryIcon = (id: CageCategory) => {
  switch (id) {
    case 'Semua':          return <LayoutGrid className="h-5 w-5" />;
    case 'Helopet & Pleci': return <Feather className="h-5 w-5" />;
    case 'Lovebird':       return <CircleDot className="h-5 w-5" />;
    case 'Murai Batu':     return <Crown className="h-5 w-5" />;
    case 'Kotak / Kacer':  return <Box className="h-5 w-5" />;
    case 'Kerodong Printing': return <Layers className="h-5 w-5" />;
    case 'Jersey & Kaos':     return <Shirt className="h-5 w-5" />;
    case 'Aksesoris & Merch': return <Sparkles className="h-5 w-5" />;
    default:               return <LayoutGrid className="h-5 w-5" />;
  }
};

export const HeroBanner: React.FC<HeroBannerProps> = ({
  selectedCategory,
  onSelectCategory,
  onScrollToCustom,
  onScrollToCatalog,
}) => {
  const [activeSlide, setActiveSlide] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % SLIDES.length);
    }, 5500);
    return () => clearInterval(timer);
  }, []);

  const current = SLIDES[activeSlide];

  return (
    <section className="bg-white shadow-sm pb-6 pt-4">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        {/* Banner Grid */}
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          {/* Main Carousel */}
          <div
            className={`relative overflow-hidden rounded-2xl bg-gradient-to-br ${current.bg} p-6 text-white lg:col-span-2 sm:p-8 min-h-[256px] flex items-center justify-between`}
            style={{ transition: 'background 0.6s ease' }}
          >
            {/* Decorative circles */}
            <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/5 pointer-events-none" />
            <div className="absolute -right-6 bottom-8 h-32 w-32 rounded-full bg-white/5 pointer-events-none" />

            <div className="relative z-10 max-w-md">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/18 px-3 py-1 text-[10px] font-bold tracking-widest uppercase backdrop-blur">
                <Sparkles className="h-3 w-3 text-yellow-300" />
                {current.badge}
              </span>
              <h1 className="mt-3 font-display text-2xl font-extrabold leading-tight sm:text-3xl">
                {current.title}
              </h1>
              <p className="mt-2 text-xs leading-relaxed text-white/85 sm:text-sm max-w-xs">
                {current.subtitle}
              </p>
              <div className="mt-5 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={current.action === 'custom' ? onScrollToCustom : onScrollToCatalog}
                  className="rounded-xl bg-white px-5 py-2.5 text-xs font-bold text-[#DC2626] shadow hover:bg-yellow-50 transition-colors cursor-pointer sm:text-sm"
                >
                  {current.cta}
                </button>
                <button
                  type="button"
                  onClick={onScrollToCustom}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/35 bg-white/12 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/22 transition-colors cursor-pointer sm:text-sm"
                >
                  <Palette className="h-4 w-4" />
                  Sangkar Custom
                </button>
              </div>
            </div>

            {/* Cage Preview */}
            <div className="hidden sm:flex shrink-0 items-center justify-center rounded-2xl bg-white/10 p-4 backdrop-blur">
              <BirdcageVisual
                config={{
                  shape: activeSlide === 1 ? 'kotak' : 'murai',
                  frameColor: '#FDE68A',
                  barColor: '#FEF3C7',
                  tebokColor: '#7C2D12',
                  accentColor: '#FBBF24',
                  motif: activeSlide === 1 ? 'batik-parang' : 'ukir-naga',
                  customText: activeSlide === 1 ? 'KICAU SERIES' : undefined,
                  hasPionCrown: true,
                }}
                className="h-40 w-40 drop-shadow-lg"
              />
            </div>

            {/* Carousel Controls */}
            <button
              type="button"
              aria-label="Slide sebelumnya"
              onClick={() => setActiveSlide((prev) => (prev - 1 + SLIDES.length) % SLIDES.length)}
              className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-black/22 p-2 text-white hover:bg-black/40 transition-colors cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Slide berikutnya"
              onClick={() => setActiveSlide((prev) => (prev + 1) % SLIDES.length)}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-black/22 p-2 text-white hover:bg-black/40 transition-colors cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            {/* Dots */}
            <div className="absolute bottom-3.5 left-1/2 flex -translate-x-1/2 gap-1.5">
              {SLIDES.map((s, i) => (
                <button
                  key={s.id}
                  type="button"
                  aria-label={`Pilih slide ${i + 1}`}
                  onClick={() => setActiveSlide(i)}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    i === activeSlide ? 'w-7 bg-white' : 'w-1.5 bg-white/40'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Right 2 Promo Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1 lg:grid-rows-2">
            <button
              type="button"
              onClick={onScrollToCustom}
              className="group flex h-full items-center justify-between gap-3 rounded-2xl border border-orange-100 bg-gradient-to-br from-[#FEF2F2] to-[#FFE8DF] p-4 text-left hover:border-[#DC2626] transition-all cursor-pointer"
            >
              <div className="min-w-0">
                <span className="inline-block rounded-lg bg-[#DC2626] px-2 py-0.5 text-[10px] font-bold text-white uppercase tracking-wide">
                  Fitur Unggulan
                </span>
                <h3 className="mt-2 font-display text-sm font-bold text-[#1A1A1A] sm:text-base leading-tight">
                  Sangkar Custom
                </h3>
                <p className="mt-1 text-xs text-gray-500">
                  Konsultasi gratis via WhatsApp
                </p>
              </div>
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#DC2626] text-white shadow group-hover:scale-110 transition-transform">
                <Palette className="h-5 w-5" />
              </div>
            </button>

            <div className="flex h-full items-center justify-between gap-3 rounded-2xl border border-amber-100 bg-gradient-to-br from-amber-50 to-orange-50 p-4">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2 py-0.5 text-[10px] font-bold text-white uppercase tracking-wide">
                  <Award className="h-3 w-3" />
                  Kualitas Lomba
                </span>
                <h3 className="mt-2 font-display text-sm font-bold text-[#1A1A1A] sm:text-base leading-tight">
                  Free Packing Kayu Aman
                </h3>
                <p className="mt-1 text-xs text-gray-500">
                  Garansi ganti unit baru jika rusak
                </p>
              </div>
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-600 text-white shadow">
                <PackageCheck className="h-5 w-5" />
              </div>
            </div>
          </div>
        </div>

        {/* Category Strip */}
        <div className="mt-6">
          <div className="mb-3 flex items-center gap-3">
            <span className="text-[11px] font-bold tracking-widest text-gray-400 uppercase">
              Kategori Pilihan
            </span>
            <div className="flex-1 h-px bg-gray-100" />
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
            {CATEGORIES.map((cat) => {
              const active = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onSelectCategory(cat.id as CageCategory)}
                  className={`flex flex-col items-center rounded-2xl border p-3 text-center transition-all duration-200 cursor-pointer ${
                    active
                      ? 'border-[#DC2626] bg-[#FEF2F2] shadow-sm ring-1 ring-[#DC2626]/20'
                      : 'border-[#EBEBEB] bg-white hover:border-orange-200 hover:bg-orange-50/40 hover:shadow-sm'
                  }`}
                >
                  <div
                    className={`flex h-11 w-11 items-center justify-center rounded-xl transition-all duration-200 ${
                      active
                        ? 'bg-[#DC2626] text-white scale-105 shadow-sm'
                        : cat.iconBg + ' group-hover:scale-105'
                    }`}
                  >
                    {getCategoryIcon(cat.id as CageCategory)}
                  </div>
                  <span
                    className={`mt-2 text-[11px] font-bold leading-tight ${
                      active ? 'text-[#DC2626]' : 'text-[#1A1A1A]'
                    }`}
                  >
                    {cat.label}
                  </span>
                  <span className="mt-0.5 text-[9px] text-gray-400 leading-tight">{cat.subtitle}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
