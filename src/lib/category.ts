import type { Product } from '../types/shop';

type Category = Product['category'];

/**
 * Tebak kategori toko dari nama produk (+ nama kategori di sistem luar bila ada).
 * Dipakai saat produk baru masuk dari Jubelio; admin tetap bisa mengubahnya di Seller Centre.
 */
export const guessCategory = (name: string, externalCategory = ''): Category => {
  const first = name.split(/\s+[/|]\s+|\s+I\s+|\s*\|\s*/)[0].toUpperCase();
  const all = `${name} ${externalCategory}`.toUpperCase();
  const isCage = first.startsWith('SANGKAR') || /\bSANGKAR\b/.test(externalCategory.toUpperCase());
  if (isCage) {
    for (const s of [first, all]) {
      if (/MURAI/.test(s)) return 'Murai Batu';
      if (/KOSAN|KOTAK|GEPENGAN/.test(s)) return 'Kotak / Kacer';
      if (/KAPSUL|LOVEBIRD|CARBON/.test(s)) return 'Lovebird';
      if (/PLECI|HELOPET|CUNGKOK|BURCIL/.test(s)) return 'Helopet & Pleci';
    }
    return 'Helopet & Pleci';
  }
  if (/^K(E)?RODONG/.test(first) || /KERODONG|KRODONG/.test(externalCategory.toUpperCase())) return 'Kerodong Printing';
  if (/^(JERSEY|KAOS)/.test(first) || /JERSEY|KAOS|PAKAIAN|APPAREL/.test(externalCategory.toUpperCase())) return 'Jersey & Kaos';
  return 'Aksesoris & Merch';
};
