import React, { useEffect, useState } from 'react';
import { ArrowUp, MessageCircle } from 'lucide-react';
import { waLink } from '../lib/utils';

export const FloatingActions: React.FC<{ whatsapp: string; storeName: string }> = ({ whatsapp, storeName }) => {
  const [showTop, setShowTop] = useState(false);

  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 700);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <div className="fixed bottom-4 right-4 z-30 flex flex-col items-end gap-2 sm:bottom-6 sm:right-6">
      {showTop && (
        <button
          type="button"
          aria-label="Kembali ke atas"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#141414] shadow-lg ring-1 ring-black/5 hover:bg-gray-50 cursor-pointer fade-up"
        >
          <ArrowUp className="h-4 w-4" />
        </button>
      )}
      <a
        href={waLink(whatsapp, `Halo ${storeName}, saya mau tanya produk.`)}
        target="_blank"
        rel="noreferrer"
        aria-label="Chat WhatsApp"
        className="group flex h-13 items-center gap-2 rounded-full bg-emerald-500 pl-3.5 pr-3.5 text-white shadow-xl shadow-emerald-500/30 transition-all hover:bg-emerald-600 sm:pr-5"
      >
        <MessageCircle className="h-6 w-6" />
        <span className="hidden text-sm font-bold sm:inline">Chat Admin</span>
      </a>
    </div>
  );
};
