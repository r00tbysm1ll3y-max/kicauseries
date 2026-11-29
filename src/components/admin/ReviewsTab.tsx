import React, { useMemo, useState } from 'react';
import { MessageSquareReply, Star, Trash2 } from 'lucide-react';
import type { Store } from '../../store/useStore';
import { useConfirm } from '../ui/confirm-context';

export const ReviewsTab: React.FC<{ store: Store }> = ({ store }) => {
  const confirm = useConfirm();
  const [filter, setFilter] = useState<'all' | 'unreplied' | 'low'>('all');
  const [replying, setReplying] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  const all = useMemo(
    () => store.products.flatMap((p) => p.reviews.map((r) => ({ review: r, product: p }))),
    [store.products]
  );
  const list = all.filter(({ review }) =>
    filter === 'unreplied' ? !review.sellerReply : filter === 'low' ? review.rating <= 3 : true
  );
  const avg = all.length ? all.reduce((s, x) => s + x.review.rating, 0) / all.length : 0;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-3">
        {[
          { l: 'Total ulasan', v: String(all.length) },
          { l: 'Rata-rata rating', v: avg ? `★ ${avg.toFixed(2)}` : '-' },
          { l: 'Belum dibalas', v: String(all.filter((x) => !x.review.sellerReply).length) },
        ].map((k) => (
          <div key={k.l} className="rounded-2xl border border-zinc-200 bg-white p-3.5">
            <div className="text-[11px] text-zinc-500">{k.l}</div>
            <div className="mt-1 font-display text-lg font-extrabold text-[#141414]">{k.v}</div>
          </div>
        ))}
      </div>

      <div className="flex gap-1.5 text-xs">
        {(
          [
            { id: 'all', l: 'Semua' },
            { id: 'unreplied', l: 'Belum dibalas' },
            { id: 'low', l: 'Rating ≤ 3' },
          ] as const
        ).map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`rounded-full px-3 py-1.5 font-semibold cursor-pointer ${filter === f.id ? 'bg-[#141414] text-white' : 'bg-white text-zinc-600 hover:bg-zinc-100'}`}
          >
            {f.l}
          </button>
        ))}
      </div>

      {list.length === 0 && <div className="ks-panel p-10 text-center text-xs text-zinc-400">Tidak ada ulasan pada filter ini.</div>}
      {list.map(({ review: r, product: p }) => (
        <div key={r.id} className="ks-panel p-4 text-xs">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-[#141414]">{r.author}</span>
                <span className="inline-flex">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star key={n} className={`h-3 w-3 ${n <= r.rating ? 'fill-amber-400 text-amber-400' : 'text-zinc-200'}`} />
                  ))}
                </span>
                <span className="text-[10px] text-zinc-400">{r.date}</span>
              </div>
              <div className="mt-0.5 line-clamp-1 text-[11px] text-zinc-500">
                {p.name} · {r.variant}
              </div>
            </div>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => {
                  setReplying(r.id);
                  setDraft(r.sellerReply ?? '');
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                <MessageSquareReply className="h-3.5 w-3.5" /> {r.sellerReply ? 'Ubah balasan' : 'Balas'}
              </button>
              <button
                type="button"
                aria-label="Hapus ulasan"
                onClick={async () => {
                  if (await confirm({ title: 'Hapus ulasan ini?', message: 'Ulasan akan hilang dari halaman produk.', confirmLabel: 'Hapus', danger: true }))
                    store.deleteReview(p.id, r.id);
                }}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <p className="mt-2 leading-relaxed text-zinc-700">{r.comment}</p>
          {r.sellerReply && replying !== r.id && (
            <div className="mt-2 rounded-lg border-l-2 border-[#DC2626] bg-zinc-50 px-3 py-2 text-[11px] text-zinc-600">
              <strong className="text-[#DC2626]">Balasan penjual:</strong> {r.sellerReply}
            </div>
          )}
          {replying === r.id && (
            <form
              className="mt-2 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                store.replyReview(p.id, r.id, draft);
                setReplying(null);
              }}
            >
              <input
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Terima kasih kak, ditunggu orderan berikutnya…"
                aria-label="Balasan penjual"
                className="ks-input py-1.5 text-xs"
              />
              <button type="submit" className="btn-primary shrink-0 px-3 py-1.5 text-xs">Simpan</button>
              <button type="button" onClick={() => setReplying(null)} className="shrink-0 rounded-lg px-2 text-zinc-500 hover:bg-zinc-100 cursor-pointer">
                Batal
              </button>
            </form>
          )}
        </div>
      ))}
    </div>
  );
};
