import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Star,
  MapPin,
  ShieldCheck,
  Truck,
  ShoppingCart,
  Minus,
  Plus,
  Check,
  Package,
  Heart,
  Share2,
  MessageCircle,
  Store,
  PenLine,
  ExternalLink,
} from 'lucide-react';
import type { Product, ProductReview } from '../types/shop';
import { formatRupiah } from '../data/catalog';
import { waLink } from '../lib/utils';
import { ProductImage } from './ProductImage';
import { ProductGallery } from './ProductGallery';
import { productPath, variantPrice, variantSku, variantStock } from '../lib/product';

interface ProductModalProps {
  product: Product | null;
  relatedProducts: Product[];
  isWishlisted: boolean;
  whatsapp: string;
  onToggleWishlist: (id: string) => void;
  onClose: () => void;
  onSelectProduct: (p: Product) => void;
  onAddToCart: (product: Product, variant: string, quantity: number) => boolean;
  onBuyNow: (product: Product, variant: string, quantity: number) => void;
  onAddReview: (productId: string, review: Pick<ProductReview, 'author' | 'rating' | 'variant' | 'comment'>) => Promise<boolean>;
}

const Stars: React.FC<{ value: number; size?: string }> = ({ value, size = 'h-3.5 w-3.5' }) => (
  <span className="inline-flex">
    {[1, 2, 3, 4, 5].map((n) => (
      <Star key={n} className={`${size} ${n <= Math.round(value) ? 'fill-amber-400 text-amber-400' : 'text-gray-200'}`} />
    ))}
  </span>
);

export const ProductModal: React.FC<ProductModalProps> = ({
  product,
  relatedProducts,
  isWishlisted,
  whatsapp,
  onToggleWishlist,
  onClose,
  onSelectProduct,
  onAddToCart,
  onBuyNow,
  onAddReview,
}) => {
  const [selectedVariant, setSelectedVariant] = useState<string>('');
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [revName, setRevName] = useState('');
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState('');
  const [reviewFilter, setReviewFilter] = useState<number | 'all'>('all');

  useEffect(() => {
    if (!product) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [product, onClose]);

  const related = useMemo(
    () =>
      product
        ? relatedProducts.filter((p) => p.id !== product.id && p.category === product.category).concat(
            relatedProducts.filter((p) => p.id !== product.id && p.category !== product.category)
          ).slice(0, 4)
        : [],
    [product, relatedProducts]
  );

  if (!product) return null;

  const activeVariant = product.variants.includes(selectedVariant) ? selectedVariant : product.variants[0];
  const curPrice = variantPrice(product, activeVariant);
  const curStock = variantStock(product, activeVariant);
  const curSku = variantSku(product, activeVariant);
  const stockStatus = curStock === 0 ? 'out' : curStock <= 5 ? 'low' : 'ok';
  const qty = Math.min(quantity, 99);
  const reviews =
    reviewFilter === 'all' ? product.reviews : product.reviews.filter((r) => r.rating === reviewFilter);

  const handleAdd = () => {
    if (onAddToCart(product, activeVariant, qty)) {
      setAdded(true);
      setTimeout(() => setAdded(false), 1400);
    }
  };

  const shareUrl = window.location.origin + productPath(product);
  const shareText = `Lihat produk ini di Kicau Series Store:\n${product.name}\nHarga: ${formatRupiah(curPrice)}\n${shareUrl}`;
  /** HP: menu bagikan bawaan (WA, FB, IG…); laptop: buka WhatsApp */
  const share = async (e: React.MouseEvent) => {
    if (!navigator.share) return; // biarkan link WhatsApp terbuka
    e.preventDefault();
    try {
      await navigator.share({ title: product.name, text: `${product.name} — ${formatRupiah(curPrice)}`, url: shareUrl });
    } catch {
      /* dibatalkan pengguna */
    }
  };
  const askText = `Halo Admin, saya mau tanya produk:\n*${product.name}*\nVarian: ${activeVariant}${curSku ? ` (SKU ${curSku})` : ''}\nApakah ready? Terima kasih.`;

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revComment.trim()) return;
    const ok = await onAddReview(product.id, {
      author: revName.trim() || 'Pembeli',
      rating: revRating,
      variant: activeVariant,
      comment: revComment.trim(),
    });
    if (ok) {
      setRevComment('');
      setShowReviewForm(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={product.name}
        className="relative max-h-[94vh] w-full max-w-4xl overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup"
          className="absolute right-4 top-4 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-gray-100 text-gray-500 hover:bg-gray-200 hover:text-gray-700 transition-colors cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex justify-center pt-3 sm:hidden">
          <div className="h-1.5 w-12 rounded-full bg-gray-200" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12">
          {/* Visual */}
          <div className="relative flex flex-col items-center justify-center bg-gradient-to-b from-[#FAFAFA] to-[#F3F3F3] p-6 md:col-span-5">
            {product.discountPercent ? (
              <span className="absolute left-4 top-4 rounded-lg bg-[#FFE97A] px-2 py-0.5 text-xs font-extrabold text-[#DC2626]">
                -{product.discountPercent}%
              </span>
            ) : null}
            <ProductGallery key={product.id} product={product} />
            <div className="mt-5 flex flex-wrap justify-center gap-2 text-[11px] text-gray-600">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-gray-100 bg-white px-3 py-1.5 shadow-sm">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                Garansi Rusak Ganti Baru
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-gray-100 bg-white px-3 py-1.5 shadow-sm">
                <Truck className="h-3.5 w-3.5 text-[#DC2626]" />
                Free Packing Kayu
              </span>
            </div>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => onToggleWishlist(product.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer ${
                  isWishlisted ? 'border-[#DC2626] bg-[#FEF2F2] text-[#DC2626]' : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300'
                }`}
              >
                <Heart className={`h-4 w-4 ${isWishlisted ? 'fill-[#DC2626]' : ''}`} />
                {isWishlisted ? 'Difavoritkan' : 'Favorit'}
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
                onClick={share}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-600 hover:border-gray-300"
              >
                <Share2 className="h-4 w-4" />
                Bagikan
              </a>
            </div>
          </div>

          {/* Info */}
          <div className="p-5 sm:p-6 md:col-span-7">
            <div className="flex items-center gap-2 pr-8">
              {product.badge && (
                <span className="rounded-lg bg-[#D0011B] px-2.5 py-0.5 text-[10px] font-bold text-white">{product.badge}</span>
              )}
              <span className="text-xs font-medium text-gray-400">{product.category}</span>
              {curSku && <span className="text-[10px] text-gray-400">· SKU {curSku}</span>}
            </div>

            <h2 className="mt-2 font-display text-lg font-bold leading-snug text-[#1A1A1A] sm:text-xl">{product.name}</h2>

            <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-gray-500">
              <span className="inline-flex items-center gap-1 font-bold text-amber-600">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                {product.rating.toFixed(1)}
                <span className="font-normal text-gray-400">({product.reviews.length} ulasan)</span>
              </span>
              <span className="text-gray-200">|</span>
              <span>{product.soldLabel}</span>
              <span className="text-gray-200">|</span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-gray-400" />
                {product.location}
              </span>
            </div>

            <div className="mt-4 flex flex-wrap items-baseline gap-3 rounded-xl border border-orange-100 bg-gradient-to-r from-[#FEF2F2] to-[#FFF8F5] px-4 py-3.5">
              <span className="font-display text-2xl font-extrabold text-[#DC2626]">{formatRupiah(curPrice)}</span>
              {product.originalPrice && (
                <span className="text-sm text-gray-400 line-through">{formatRupiah(product.originalPrice)}</span>
              )}
              {product.discountPercent ? (
                <span className="ml-auto rounded-lg bg-[#DC2626] px-2 py-0.5 text-[10px] font-bold text-white">
                  HEMAT {formatRupiah((product.originalPrice ?? product.price) - product.price)}
                </span>
              ) : null}
            </div>

            {product.variants.length <= 1 && product.variants[0] === 'Standar' ? (
              <p className="mt-4 rounded-xl bg-gray-50 px-3.5 py-2.5 text-xs text-gray-600">
                Pilihan <strong>warna / ukuran / motif</strong> tulis di kolom catatan saat pesan, atau tanyakan dulu via WhatsApp.
              </p>
            ) : (
            <div className="mt-4">
              <div className="mb-2 text-xs font-bold uppercase tracking-wider text-gray-500">Pilih Varian</div>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((v) => {
                  const active = activeVariant === v;
                  return (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setSelectedVariant(v)}
                      className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                        active
                          ? 'border-[#DC2626] bg-[#FEF2F2] text-[#DC2626] shadow-sm ring-1 ring-[#DC2626]/20'
                          : 'border-gray-200 text-gray-700 hover:border-orange-300 hover:bg-orange-50/30'
                      }`}
                    >
                      {active && <Check className="mr-1 inline h-3 w-3" />}
                      {v}
                    </button>
                  );
                })}
              </div>
            </div>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-4">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-500">Kuantitas</span>
              <div className="inline-flex items-center overflow-hidden rounded-xl border-2 border-gray-200">
                <button
                  type="button"
                  aria-label="Kurangi"
                  onClick={() => setQuantity(Math.max(1, qty - 1))}
                  className="px-3 py-2 text-gray-600 hover:bg-gray-100 cursor-pointer"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-10 text-center text-sm font-bold text-[#1A1A1A]">{qty}</span>
                <button
                  type="button"
                  aria-label="Tambah"
                  onClick={() => setQuantity(Math.min(99, qty + 1))}
                  className="px-3 py-2 text-gray-600 hover:bg-gray-100 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  stockStatus === 'out' ? 'stock-out' : stockStatus === 'low' ? 'stock-low' : 'stock-ok'
                }`}
              >
                <Package className="h-3 w-3" />
                {curStock === 0 ? 'Stok Habis' : product.isPreorder ? 'Pre-Order' : stockStatus === 'low' ? 'Sisa sedikit' : 'Tersedia'}
              </span>
            </div>

            {/* CTA */}
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={curStock === 0}
                onClick={handleAdd}
                className="flex items-center justify-center gap-2 rounded-2xl border-2 border-[#DC2626] bg-[#FEF2F2] py-3 text-sm font-bold text-[#DC2626] hover:bg-[#FEE2E2] active:scale-[0.98] disabled:cursor-not-allowed disabled:border-gray-200 disabled:bg-gray-100 disabled:text-gray-400 transition-all cursor-pointer"
              >
                {added ? <Check className="h-4 w-4" /> : <ShoppingCart className="h-4 w-4" />}
                {added ? 'Ditambahkan!' : 'Keranjang'}
              </button>
              <button
                type="button"
                disabled={curStock === 0}
                onClick={() => onBuyNow(product, activeVariant, qty)}
                className="rounded-2xl bg-[#DC2626] py-3 text-sm font-bold text-white shadow hover:bg-[#B91C1C] active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-400 transition-all cursor-pointer"
              >
                {curStock === 0 ? 'Stok Habis' : `Beli Sekarang • ${formatRupiah(curPrice * qty)}`}
              </button>
            </div>
            <a
              href={waLink(whatsapp, askText)}
              target="_blank"
              rel="noreferrer"
              className="mt-2 flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
            >
              <MessageCircle className="h-4 w-4" />
              {curStock === 0 ? 'Tanya restok / pre-order via WhatsApp' : 'Tanya penjual via WhatsApp'}
            </a>
            {product.tokopediaUrl && (
              <a
                href={product.tokopediaUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold text-gray-500 hover:bg-gray-50 hover:text-[#141414]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Lihat foto & varian lengkap di Tokopedia
              </a>
            )}

            <div className="mt-4 border-t border-gray-100 pt-4">
              <div className="mb-2 text-xs font-bold uppercase tracking-wider text-gray-500">Deskripsi</div>
              <p className="whitespace-pre-line text-xs leading-relaxed text-gray-600">{product.description}</p>
            </div>

            {(product.specs.length > 0 || (product.material && product.material !== '-') || product.weightGram) && (
            <div className="mt-3 space-y-1.5 rounded-xl border border-gray-100 bg-gray-50 p-3.5 text-xs">
              {product.material && product.material !== '-' && (
                <div className="flex justify-between gap-2">
                  <span className="text-gray-500">Material</span>
                  <span className="text-right font-semibold text-[#1A1A1A]">{product.material}</span>
                </div>
              )}
              {product.specs.map((spec) => (
                <div key={spec.label} className="flex justify-between gap-2">
                  <span className="text-gray-500">{spec.label}</span>
                  <span className="text-right font-semibold text-[#1A1A1A]">{spec.value}</span>
                </div>
              ))}
              {product.weightGram ? (
                <div className="flex justify-between gap-2">
                  <span className="text-gray-500">Berat Kirim</span>
                  <span className="text-right font-semibold text-[#1A1A1A]">
                    {(product.weightGram / 1000).toLocaleString('id-ID')} kg
                  </span>
                </div>
              ) : null}
            </div>
            )}

            {/* Reviews */}
            <div className="mt-5 border-t border-gray-100 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-display text-2xl font-extrabold text-[#141414]">{product.rating.toFixed(1)}</span>
                  <div>
                    <Stars value={product.rating} />
                    <div className="text-[11px] text-gray-400">{product.reviews.length} ulasan pembeli</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowReviewForm((s) => !s)}
                  className="inline-flex items-center gap-1 rounded-xl border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:border-[#DC2626] hover:text-[#DC2626] cursor-pointer"
                >
                  <PenLine className="h-3.5 w-3.5" />
                  Tulis Ulasan
                </button>
              </div>

              {showReviewForm && (
                <form onSubmit={submitReview} className="mt-3 space-y-2.5 rounded-xl border border-gray-200 bg-gray-50 p-3.5 fade-up">
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        aria-label={`${n} bintang`}
                        onClick={() => setRevRating(n)}
                        className="cursor-pointer"
                      >
                        <Star className={`h-6 w-6 ${n <= revRating ? 'fill-amber-400 text-amber-400' : 'text-gray-300'}`} />
                      </button>
                    ))}
                    <span className="ml-2 text-xs text-gray-500">Varian: {activeVariant}</span>
                  </div>
                  <input
                    value={revName}
                    onChange={(e) => setRevName(e.target.value)}
                    placeholder="Nama kamu (opsional)"
                    maxLength={40}
                    className="ks-input text-xs"
                  />
                  <textarea
                    required
                    rows={3}
                    value={revComment}
                    onChange={(e) => setRevComment(e.target.value)}
                    placeholder="Ceritakan kualitas produk & pengirimannya…"
                    maxLength={500}
                    className="ks-input resize-none text-xs"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowReviewForm(false)}
                      className="rounded-xl px-3 py-1.5 text-xs font-semibold text-gray-600 hover:bg-gray-100 cursor-pointer"
                    >
                      Batal
                    </button>
                    <button type="submit" className="btn-primary px-4 py-1.5 text-xs">
                      Kirim Ulasan
                    </button>
                  </div>
                </form>
              )}

              {product.reviews.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
                  {(['all', 5, 4, 3, 2, 1] as const).map((f) => {
                    const count = f === 'all' ? product.reviews.length : product.reviews.filter((r) => r.rating === f).length;
                    return (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setReviewFilter(f)}
                        className={`rounded-lg border px-2.5 py-1 font-semibold cursor-pointer ${
                          reviewFilter === f ? 'border-[#DC2626] bg-[#FEF2F2] text-[#DC2626]' : 'border-gray-200 text-gray-600'
                        }`}
                      >
                        {f === 'all' ? 'Semua' : `${f} ★`} ({count})
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="mt-3 space-y-2.5">
                {product.reviews.length === 0 && (
                  <p className="rounded-xl bg-gray-50 p-4 text-center text-xs text-gray-400">
                    Belum ada ulasan. Jadilah yang pertama memberi ulasan!
                  </p>
                )}
                {reviews.slice(0, 20).map((rev) => (
                  <div key={rev.id} className="rounded-xl border border-gray-100 bg-gray-50 p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#1A1A1A]">{rev.author}</span>
                      <span className="text-[10px] text-gray-400">{rev.date}</span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-2">
                      <Stars value={rev.rating} size="h-3 w-3" />
                      <span className="text-[10px] text-gray-400">Varian: {rev.variant}</span>
                    </div>
                    <p className="mt-1.5 leading-relaxed text-gray-700">{rev.comment}</p>
                    {rev.sellerReply && (
                      <div className="mt-2 rounded-lg border-l-2 border-[#DC2626] bg-white px-2.5 py-2 text-[11px] text-gray-600">
                        <span className="mb-0.5 flex items-center gap-1 font-bold text-[#DC2626]">
                          <Store className="h-3 w-3" /> Balasan Penjual
                        </span>
                        {rev.sellerReply}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {related.length > 0 && (
          <div className="border-t border-gray-100 bg-[#FAFAFA] p-5 sm:p-6">
            <div className="mb-3 text-xs font-bold uppercase tracking-wider text-gray-500">Produk Serupa</div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {related.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectProduct(p)}
                  className="rounded-xl border border-gray-100 bg-white p-2.5 text-left transition-all hover:border-orange-200 hover:shadow-sm cursor-pointer"
                >
                  <div className={`flex aspect-square items-center justify-center overflow-hidden rounded-lg bg-[#F9F9F9]`}>
                    <ProductImage imageUrl={p.imageUrl} visual={p.visual} alt={p.name} className="h-full w-full" />
                  </div>
                  <div className="mt-2 line-clamp-2 text-[11px] font-semibold leading-snug text-[#1A1A1A]">{p.name}</div>
                  <div className="mt-1 font-display text-xs font-extrabold text-[#DC2626]">{formatRupiah(p.price)}</div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
