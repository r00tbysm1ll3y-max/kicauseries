import type { Product, ProductVariant } from '../types/shop';

/** Daftar varian lengkap. Produk lama (hanya nama varian) diubah jadi objek tanpa SKU/harga/stok sendiri. */
export const getVariantOptions = (p: Pick<Product, 'variants' | 'variantOptions'>): ProductVariant[] =>
  p.variantOptions && p.variantOptions.length > 0 ? p.variantOptions : p.variants.map((name) => ({ name }));

export const findVariant = (p: Pick<Product, 'variants' | 'variantOptions'>, name: string): ProductVariant | undefined =>
  getVariantOptions(p).find((v) => v.name === name);

/** Harga untuk varian tertentu (kosong → harga produk) */
export const variantPrice = (p: Product, variantName?: string): number => {
  const v = variantName ? findVariant(p, variantName) : undefined;
  return v?.price ?? p.price;
};

/** Stok untuk varian tertentu (kosong → stok produk) */
export const variantStock = (p: Product, variantName?: string): number => {
  const v = variantName ? findVariant(p, variantName) : undefined;
  return v?.stock ?? p.stock;
};

/** SKU varian, atau SKU induk bila varian tidak punya SKU sendiri */
export const variantSku = (p: Product, variantName?: string): string | undefined => {
  const v = variantName ? findVariant(p, variantName) : undefined;
  return v?.sku || p.sku || undefined;
};

/** Rentang harga bila tiap varian berbeda harga */
export const priceRange = (p: Product): { min: number; max: number } => {
  const prices = getVariantOptions(p).map((v) => v.price ?? p.price);
  return { min: Math.min(p.price, ...prices), max: Math.max(p.price, ...prices) };
};

/**
 * Rapikan produk sebelum disimpan:
 * - `variants` selalu sama dengan nama-nama di `variantOptions`
 * - bila semua varian punya stok sendiri, stok produk = jumlahnya
 * - harga produk = harga varian termurah (agar katalog & filter tetap benar)
 */
export const normalizeProduct = (p: Product): Product => {
  const opts = (p.variantOptions ?? []).filter((v) => v.name.trim());
  if (opts.length === 0) {
    const { variantOptions: _drop, ...rest } = p;
    void _drop;
    return { ...rest, variants: Array.isArray(p.variants) && p.variants.length ? p.variants : ['Standar'] };
  }
  const allStock = opts.every((v) => typeof v.stock === 'number');
  const priced = opts.filter((v) => typeof v.price === 'number').map((v) => v.price as number);
  return {
    ...p,
    variantOptions: opts,
    variants: opts.map((v) => v.name),
    stock: allStock ? opts.reduce((s, v) => s + (v.stock ?? 0), 0) : p.stock,
    price: priced.length === opts.length ? Math.min(...priced) : p.price,
  };
};
