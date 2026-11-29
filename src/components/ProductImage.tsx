import React, { useState } from 'react';
import { ImageOff } from 'lucide-react';
import type { CageVisualConfig } from '../types/shop';

interface ProductImageProps {
  imageUrl?: string;
  /** Tidak dipakai lagi untuk tampilan; dipertahankan agar data lama tetap kompatibel */
  visual?: CageVisualConfig;
  alt: string;
  className?: string;
  fallbackSize?: 'sm' | 'md' | 'lg';
}

/** Foto produk; bila belum ada / gagal dimuat, tampilkan placeholder netral. */
export const ProductImage: React.FC<ProductImageProps> = ({ imageUrl, alt, className = '', fallbackSize = 'md' }) => {
  const [failed, setFailed] = useState(false);
  if (imageUrl && !failed) {
    return (
      <img
        src={imageUrl}
        alt={alt}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className={`h-full w-full object-cover ${className}`}
      />
    );
  }
  const icon = fallbackSize === 'sm' ? 'h-5 w-5' : 'h-10 w-10';
  return (
    <div
      role="img"
      aria-label={`${alt} (belum ada foto)`}
      className={`flex h-full w-full flex-col items-center justify-center gap-1.5 bg-zinc-100 text-zinc-400 ${className}`}
    >
      <ImageOff className={icon} />
      {fallbackSize !== 'sm' && <span className="text-[11px] font-semibold">Belum ada foto</span>}
    </div>
  );
};
