import React, { useState } from 'react';
import {
  Award,
  ChevronDown,
  Headphones,
  MapPin,
  MessageCircle,
  ShieldCheck,
  Store,
  Truck,
} from 'lucide-react';
import type { StoreSettings } from '../types/shop';
import { waLink } from '../lib/utils';

const FAQS = [
  {
    q: 'Bagaimana cara memesan?',
    a: 'Pilih produk, masukkan ke keranjang, lalu klik "Pesan". Isi nama, nomor WhatsApp dan alamat, lalu tekan "Kirim via WhatsApp". Detail pesanan otomatis terisi di chat — tinggal tekan kirim.',
  },
  {
    q: 'Kapan saya membayar?',
    a: 'Setelah admin membalas chat kamu dan mengonfirmasi ketersediaan stok, ongkir, serta total akhir. Pembayaran bisa transfer bank, QRIS / e-wallet, atau COD untuk area tertentu. Jangan transfer sebelum ada konfirmasi dari admin.',
  },
  {
    q: 'Apakah stok yang tampil di web selalu akurat?',
    a: 'Stok di web adalah perkiraan karena produk juga dijual di toko offline & marketplace. Ketersediaan pasti akan dikonfirmasi admin lewat WhatsApp sebelum kamu membayar.',
  },
  {
    q: 'Berapa lama pembuatan sangkar custom?',
    a: 'Pesanan custom diatur langsung via WhatsApp. Umumnya dikerjakan 7–14 hari kerja tergantung tingkat kerumitan & antrean, dan admin akan mengirim foto progres.',
  },
  {
    q: 'Apakah sangkar aman saat dikirim?',
    a: 'Semua sangkar dikirim dengan packing kayu tebal. Jika ada kerusakan akibat ekspedisi, kirim video unboxing dan kami ganti unit baru tanpa biaya tambahan.',
  },
  {
    q: 'Bagaimana saya tahu pesanan sudah dikirim?',
    a: 'Admin akan mengabari lewat WhatsApp beserta nama ekspedisi dan nomor resi begitu sangkar dikirim.',
  },
  {
    q: 'Bisa retur atau tukar ukuran?',
    a: 'Produk ready stock bisa ditukar dalam 3 hari setelah diterima selama belum dipakai dan kemasan masih lengkap. Produk custom tidak dapat diretur kecuali ada cacat produksi.',
  },
];

interface StoreFooterProps {
  settings: StoreSettings;
  onOpenAdmin: () => void;
}

export const StoreFooter: React.FC<StoreFooterProps> = ({ settings, onOpenAdmin }) => {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  const socials = [
    { label: 'Instagram', href: settings.instagram, cls: 'text-[#DC2626]' },
    { label: 'TikTok', href: settings.tiktok, cls: 'text-[#1A1A1A]' },
    { label: 'Facebook', href: settings.facebook, cls: 'text-blue-700' },
    { label: 'Tokopedia', href: settings.tokopedia, cls: 'text-emerald-600' },
    { label: 'Linktree', href: settings.linktree, cls: 'text-sky-700' },
  ].filter((s) => s.href);

  return (
    <>
      {/* FAQ & Bantuan */}
      <section id="bantuan" className="mx-auto mt-5 max-w-7xl scroll-mt-28 px-4 pb-10 sm:px-6">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="ks-panel p-5 sm:p-6 lg:col-span-8">
            <h2 className="section-title">Pertanyaan Umum</h2>
            <div className="mt-4 divide-y divide-gray-100">
              {FAQS.map((f, i) => {
                const open = openIdx === i;
                return (
                  <div key={f.q}>
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => setOpenIdx(open ? null : i)}
                      className="flex w-full items-center justify-between gap-3 py-3.5 text-left text-sm font-semibold text-[#141414] hover:text-[#DC2626] cursor-pointer"
                    >
                      {f.q}
                      <ChevronDown className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
                    </button>
                    {open && <p className="pb-4 pr-6 text-xs leading-relaxed text-gray-600 fade-up">{f.a}</p>}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-4 lg:col-span-4">
            <div className="shopee-gradient relative overflow-hidden rounded-2xl p-5 text-white shadow-lg">
              <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-white/10" />
              <Headphones className="h-7 w-7 text-yellow-300" />
              <h3 className="mt-3 font-display text-lg font-extrabold">Butuh bantuan / konsultasi custom?</h3>
              <p className="mt-1 text-xs text-white/80">Tim kami siap membantu memilih sangkar yang pas untuk burungmu.</p>
              <a
                href={waLink(settings.whatsapp, `Halo ${settings.storeName}, saya mau konsultasi.`)}
                target="_blank"
                rel="noreferrer"
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-emerald-700 hover:bg-emerald-50"
              >
                <MessageCircle className="h-4 w-4" />
                Chat WhatsApp {settings.whatsapp}
              </a>
            </div>
            <div className="ks-panel p-5">
              <h3 className="font-display text-sm font-extrabold text-[#141414]">Cara Pesan</h3>
              <ol className="mt-3 space-y-3 text-xs text-gray-600">
                {[
                  'Pilih produk & masukkan ke keranjang',
                  'Isi nama, nomor WA & alamat, lalu tekan "Kirim via WhatsApp"',
                  'Admin membalas info stok, ongkir & cara bayar',
                ].map((t, i) => (
                  <li key={t} className="flex items-start gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#DC2626] text-[11px] font-bold text-white">
                      {i + 1}
                    </span>
                    <span className="pt-0.5">{t}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </section>

      <footer id="footer-info" className="border-t-4 border-[#DC2626] bg-white pb-24 pt-8 text-xs text-gray-600 sm:pb-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="grid grid-cols-1 gap-4 border-b border-[#EBEBEB] pb-6 min-[420px]:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: ShieldCheck, t: 'Garansi Packing Kayu', d: 'Rusak di ekspedisi langsung kami ganti unit baru.' },
              { icon: Award, t: 'Pengrajin Asli Tulungagung', d: 'Sangkar helopet, kapsul, plafon akrilik & kerodong printing.' },
              { icon: Truck, t: 'Kirim Seluruh Indonesia', d: 'Kargo aman & cepat untuk sangkar ukuran besar.' },
              { icon: Headphones, t: 'Konsultasi Custom', d: 'Bisa request logo tim SF/BC & ukuran khusus lomba.' },
            ].map(({ icon: Icon, t, d }) => (
              <div key={t} className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF2F2] text-[#DC2626]">
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-bold text-[#1A1A1A]">{t}</div>
                  <p className="mt-0.5 text-[11px] text-gray-500">{d}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6 border-b border-[#EBEBEB] py-6 sm:grid-cols-3">
            <div>
              <div className="flex items-center gap-2">
                <img src="/logo-kicau-series.png" alt="" className="h-9 w-9 rounded-full object-cover ring-2 ring-[#DC2626]" />
                <span className="font-display text-sm font-extrabold text-[#141414]">{settings.storeName}</span>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-gray-500">{settings.tagline}</p>
              <p className="mt-2 flex items-start gap-1.5 text-[11px] text-gray-500">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {settings.address}
              </p>
            </div>
            <div>
              <div className="mb-2 font-bold uppercase tracking-wider text-gray-400">Layanan</div>
              <ul className="space-y-1.5">
                <li><a href="#katalog-section" className="hover:text-[#DC2626]">Katalog Produk</a></li>
                <li><a href="#custom-studio" className="hover:text-[#DC2626]">Sangkar Custom</a></li>
                <li><a href="#bantuan" className="hover:text-[#DC2626]">FAQ & Bantuan</a></li>
              </ul>
            </div>
            <div>
              <div className="mb-2 font-bold uppercase tracking-wider text-gray-400">Ikuti Kami</div>
              <ul className="space-y-1.5">
                <li>
                  <a href={waLink(settings.whatsapp)} target="_blank" rel="noreferrer" className="font-semibold text-emerald-700 hover:underline">
                    WhatsApp ({settings.whatsapp})
                  </a>
                </li>
                {socials.map((s) => (
                  <li key={s.label}>
                    <a href={s.href} target="_blank" rel="noreferrer" className={`font-semibold hover:underline ${s.cls}`}>
                      {s.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-5 flex flex-col items-center justify-between gap-2 text-center text-[11px] text-gray-400 sm:flex-row">
            <span>
              © {new Date().getFullYear()} <strong className="text-[#DC2626]">{settings.storeName}</strong>. Semua hak dilindungi.
            </span>
            <button type="button" onClick={onOpenAdmin} className="inline-flex items-center gap-1 hover:text-[#141414] cursor-pointer">
              <Store className="h-3 w-3" /> Seller Centre
            </button>
          </div>
        </div>
      </footer>
    </>
  );
};
