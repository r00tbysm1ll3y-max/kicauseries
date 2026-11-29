/**
 * Halaman yang dirender server agar link yang dibagikan di WhatsApp / Facebook / Google
 * tampil dengan foto, nama & harga produk (bot pratinjau link tidak menjalankan JavaScript).
 * Isi halaman tetap aplikasi React yang sama (index.html); hanya bagian <head> yang dilengkapi.
 */
import type { IncomingMessage } from 'node:http';
import type { Product, StoreSettings } from '../src/types/shop.ts';
import { productImages, productPath } from '../src/lib/product.ts';

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Teks satu baris untuk deskripsi meta (maks. ~160 karakter) */
const oneLine = (s: string, max = 160) => {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max - 1).trimEnd() + '…' : t;
};

const rupiah = (n: number) => 'Rp' + Math.round(n).toLocaleString('id-ID');

/** Alamat web (https://domain) dari permintaan, atau SITE_URL bila diisi */
export const siteOrigin = (req: IncomingMessage): string => {
  const fixed = process.env.SITE_URL?.trim().replace(/\/+$/, '');
  if (fixed) return fixed;
  const h = req.headers;
  const host = String(h['x-forwarded-host'] ?? h.host ?? 'localhost').split(',')[0].trim();
  const proto = String(h['x-forwarded-proto'] ?? (host.startsWith('localhost') || host.startsWith('127.') ? 'http' : 'https'))
    .split(',')[0]
    .trim();
  return `${proto}://${host}`;
};

const absolute = (origin: string, url: string) => (/^https?:\/\//i.test(url) ? url : origin + (url.startsWith('/') ? url : '/' + url));

interface Meta {
  title: string;
  description: string;
  url: string;
  image?: string;
  type: 'website' | 'product';
  extra?: string;
}

/** Ganti <title> dan sisipkan tag meta/OG ke index.html */
export const injectMeta = (html: string, m: Meta): string => {
  const tags = [
    `<meta name="description" content="${esc(m.description)}" />`,
    `<link rel="canonical" href="${esc(m.url)}" />`,
    `<meta property="og:site_name" content="Kicau Series Store" />`,
    `<meta property="og:locale" content="id_ID" />`,
    `<meta property="og:type" content="${m.type}" />`,
    `<meta property="og:title" content="${esc(m.title)}" />`,
    `<meta property="og:description" content="${esc(m.description)}" />`,
    `<meta property="og:url" content="${esc(m.url)}" />`,
    ...(m.image
      ? [
          `<meta property="og:image" content="${esc(m.image)}" />`,
          `<meta property="og:image:alt" content="${esc(m.title)}" />`,
          `<meta name="twitter:image" content="${esc(m.image)}" />`,
        ]
      : []),
    `<meta name="twitter:card" content="${m.image ? 'summary_large_image' : 'summary'}" />`,
    `<meta name="twitter:title" content="${esc(m.title)}" />`,
    `<meta name="twitter:description" content="${esc(m.description)}" />`,
    m.extra ?? '',
  ].join('\n    ');
  // Buang tag bawaan yang akan diganti (bila ada di index.html)
  const cleaned = html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${esc(m.title)}</title>`)
    .replace(/\s*<meta\s+(?:name|property)="(?:description|og:[^"]+|twitter:[^"]+)"[^>]*>/gi, '')
    .replace(/\s*<link\s+rel="canonical"[^>]*>/gi, '');
  return cleaned.replace(/<\/head>/i, `    ${tags}\n  </head>`);
};

/** JSON-LD aman disisipkan di <script> */
const jsonLd = (data: unknown) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;

export const renderProductPage = (html: string, p: Product, settings: StoreSettings, origin: string): string => {
  const url = origin + productPath(p);
  const images = productImages(p).map((u) => absolute(origin, u));
  const desc = oneLine(`${rupiah(p.price)} · ${p.description || p.name} · ${settings.storeName}, ${p.location}. Pesan via WhatsApp.`);
  const inStock = p.stock > 0;
  return injectMeta(html, {
    title: `${p.name} — ${rupiah(p.price)} | ${settings.storeName}`,
    description: desc,
    url,
    image: images[0] ?? absolute(origin, '/logo-kicau-series.png'),
    type: 'product',
    extra: [
      `<meta property="product:price:amount" content="${Math.round(p.price)}" />`,
      `<meta property="product:price:currency" content="IDR" />`,
      `<meta property="product:availability" content="${inStock ? 'in stock' : 'out of stock'}" />`,
      jsonLd({
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: p.name,
        description: oneLine(p.description || p.name, 500),
        image: images.length ? images : undefined,
        sku: p.sku || p.id,
        brand: { '@type': 'Brand', name: p.brand || settings.storeName },
        category: p.category,
        offers: {
          '@type': 'Offer',
          url,
          priceCurrency: 'IDR',
          price: Math.round(p.price),
          availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
          seller: { '@type': 'Organization', name: settings.storeName },
        },
        ...(p.reviews.length
          ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: p.rating, reviewCount: p.reviews.length } }
          : {}),
      }),
    ].join('\n    '),
  });
};

export const renderHomePage = (html: string, settings: StoreSettings, origin: string): string =>
  injectMeta(html, {
    title: `${settings.storeName} — Sangkar Burung, Kerodong & Jersey Kicau Mania · Tulungagung`,
    description: oneLine(
      `${settings.tagline || 'Sangkar burung, kerodong & jersey kicau mania'}. Produk asli Tulungagung, packing kayu aman, kirim ke seluruh Indonesia. Pesan langsung via WhatsApp.`
    ),
    url: origin + '/',
    image: absolute(origin, '/logo-kicau-series.png'),
    type: 'website',
    extra: jsonLd({
      '@context': 'https://schema.org',
      '@type': 'Store',
      name: settings.storeName,
      url: origin + '/',
      image: absolute(origin, '/logo-kicau-series.png'),
      address: settings.address ? { '@type': 'PostalAddress', streetAddress: settings.address, addressCountry: 'ID' } : undefined,
    }),
  });

export const renderSitemap = (products: Product[], origin: string): string => {
  const urls = [
    `  <url><loc>${esc(origin)}/</loc><changefreq>daily</changefreq><priority>1.0</priority></url>`,
    ...products
      .filter((p) => !p.isHidden)
      .map((p) => {
        const imgs = productImages(p)
          .slice(0, 5)
          .map((u) => `<image:image><image:loc>${esc(absolute(origin, u))}</image:loc></image:image>`)
          .join('');
        const lastmod = p.syncedAt ? `<lastmod>${esc(p.syncedAt.slice(0, 10))}</lastmod>` : '';
        return `  <url><loc>${esc(origin + productPath(p))}</loc>${lastmod}<changefreq>weekly</changefreq><priority>0.8</priority>${imgs}</url>`;
      }),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls.join('\n')}\n</urlset>\n`;
};

export const renderRobots = (origin: string): string =>
  `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${origin}/sitemap.xml\n`;
