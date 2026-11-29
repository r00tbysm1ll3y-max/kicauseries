import React, { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Play } from 'lucide-react';
import type { Product } from '../types/shop';
import { productImages } from '../lib/product';
import { ProductImage } from './ProductImage';

type Media = { type: 'image'; url: string } | { type: 'video'; url: string };

/** Galeri foto & video di halaman produk. Pasang `key={product.id}` agar kembali ke foto pertama saat ganti produk. */
export const ProductGallery: React.FC<{ product: Product }> = ({ product }) => {
  const media: Media[] = [
    ...productImages(product).map((url) => ({ type: 'image' as const, url })),
    ...(product.videoUrl ? [{ type: 'video' as const, url: product.videoUrl }] : []),
  ];
  const [index, setIndex] = useState(0);
  const touchX = useRef<number | null>(null);
  const cur = media[Math.min(index, media.length - 1)];
  const go = (d: number) => setIndex((i) => (i + d + media.length) % media.length);

  return (
    <div className="w-full max-w-[340px]">
      <div
        className="relative aspect-square w-full overflow-hidden rounded-2xl bg-white shadow-sm"
        onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touchX.current === null || media.length < 2) return;
          const dx = e.changedTouches[0].clientX - touchX.current;
          if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
          touchX.current = null;
        }}
      >
        {!cur ? (
          <ProductImage imageUrl={undefined} alt={product.name} />
        ) : cur.type === 'video' ? (
          <video
            key={cur.url}
            src={cur.url}
            controls
            playsInline
            preload="metadata"
            poster={product.imageUrl}
            className="h-full w-full bg-black object-contain"
          />
        ) : (
          <ProductImage imageUrl={cur.url} alt={product.name} />
        )}
        {media.length > 1 && (
          <>
            <button
              type="button"
              aria-label="Foto sebelumnya"
              onClick={() => go(-1)}
              className="absolute left-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-gray-700 shadow hover:bg-white cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Foto berikutnya"
              onClick={() => go(1)}
              className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-gray-700 shadow hover:bg-white cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <span className="absolute bottom-2 right-2 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-semibold text-white">
              {index + 1}/{media.length}
            </span>
          </>
        )}
      </div>

      {media.length > 1 && (
        <div className="mt-2.5 flex gap-1.5 overflow-x-auto pb-1">
          {media.map((m, i) => (
            <button
              key={m.url}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={m.type === 'video' ? 'Putar video' : `Lihat foto ${i + 1}`}
              className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border-2 bg-white cursor-pointer ${
                i === index ? 'border-[#DC2626]' : 'border-transparent opacity-75 hover:opacity-100'
              }`}
            >
              {m.type === 'video' ? (
                <>
                  {product.imageUrl ? (
                    <img src={product.imageUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
                  ) : (
                    <span className="block h-full w-full bg-gray-800" />
                  )}
                  <span className="absolute inset-0 flex items-center justify-center bg-black/40">
                    <Play className="h-5 w-5 fill-white text-white" />
                  </span>
                </>
              ) : (
                <img src={m.url} alt="" className="h-full w-full object-cover" loading="lazy" />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
