import React from 'react';
import { Brush, Hammer, MessageCircle, PenTool, Ruler, Sparkles } from 'lucide-react';
import { waLink } from '../lib/utils';
import { BirdcageVisual } from './BirdcageVisual';

interface CustomOrderSectionProps {
  whatsapp: string;
  storeName: string;
}

const CUSTOM_OPTIONS = [
  { icon: Ruler, title: 'Model & Ukuran', desc: 'Helopet, kapsul, murai, kotak/kosan — ukuran sesuai kebutuhan lomba' },
  { icon: Brush, title: 'Warna & Motif', desc: 'Warna stabilo, natural, decal, hologram, atau motif pilihanmu' },
  { icon: PenTool, title: 'Ukir Nama / Logo', desc: 'Nama tim, SF/BC, atau logo komunitas' },
  { icon: Hammer, title: 'Aksesoris', desc: 'Tebok, plafon akrilik, tangkringan, cepuk & kelengkapan lain' },
];

const STEPS = [
  'Chat admin via WhatsApp, ceritakan keinginanmu & kirim foto referensi bila ada',
  'Admin memberi rincian harga & estimasi waktu pengerjaan',
  'Setelah deal, sangkar dikerjakan — kamu dapat update foto progres',
];

export const CustomOrderSection: React.FC<CustomOrderSectionProps> = ({ whatsapp, storeName }) => {
  const template = [
    `Halo ${storeName}, saya mau pesan sangkar custom:`,
    '- Jenis burung: ',
    '- Model sangkar: ',
    '- Ukuran: ',
    '- Warna / motif: ',
    '- Ukir nama / logo: ',
    '- Budget: ',
    '',
    '(Foto referensi saya lampirkan)',
  ].join('\n');

  return (
    <section id="custom-studio" className="mx-auto mt-5 max-w-7xl scroll-mt-28 px-4 sm:px-6">
      <div className="ks-panel overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="shopee-gradient relative flex flex-col justify-center overflow-hidden p-6 text-white sm:p-8 lg:col-span-5">
            <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/5" />
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[10px] font-bold uppercase tracking-widest">
              <Sparkles className="h-3 w-3 text-yellow-300" />
              Sangkar Custom
            </span>
            <h2 className="mt-3 font-display text-2xl font-extrabold leading-tight sm:text-3xl">
              Punya desain sendiri? Kami buatkan.
            </h2>
            <p className="mt-2 max-w-md text-sm text-white/80">
              Semua pesanan custom diatur langsung dengan admin lewat WhatsApp — dari model, ukuran, warna, sampai ukiran nama tim.
            </p>
            <a
              href={waLink(whatsapp, template)}
              target="_blank"
              rel="noreferrer"
              className="mt-5 inline-flex w-fit items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-black/20 hover:bg-emerald-600"
            >
              <MessageCircle className="h-5 w-5" />
              Konsultasi Custom via WhatsApp
            </a>
            <div className="pointer-events-none absolute -bottom-6 right-4 hidden opacity-25 sm:block">
              <BirdcageVisual
                config={{
                  shape: 'murai',
                  frameColor: '#FDE68A',
                  barColor: '#FEF3C7',
                  tebokColor: '#7C2D12',
                  accentColor: '#FBBF24',
                  motif: 'ukir-naga',
                  hasPionCrown: true,
                }}
                className="h-40 w-40"
              />
            </div>
          </div>

          <div className="p-6 sm:p-8 lg:col-span-7">
            <div className="text-[11px] font-bold uppercase tracking-widest text-gray-400">Bisa custom apa saja?</div>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {CUSTOM_OPTIONS.map(({ icon: Icon, title, desc }) => (
                <div key={title} className="flex items-start gap-3 rounded-xl border border-gray-100 bg-gray-50/60 p-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FEF2F2] text-[#DC2626]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-[#141414]">{title}</div>
                    <div className="mt-0.5 text-xs text-gray-500">{desc}</div>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-5 text-[11px] font-bold uppercase tracking-widest text-gray-400">Cara pesan</div>
            <ol className="mt-3 space-y-2.5">
              {STEPS.map((s, i) => (
                <li key={s} className="flex items-start gap-2.5 text-xs text-gray-600">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#141414] text-[11px] font-bold text-white">
                    {i + 1}
                  </span>
                  <span className="pt-0.5">{s}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
};
