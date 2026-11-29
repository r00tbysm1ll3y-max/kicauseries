import React, { useMemo, useState } from 'react';
import { Download, MessageCircle, Search } from 'lucide-react';
import { formatRupiah } from '../../data/catalog';
import { normalizePhone, waLink } from '../../lib/utils';
import { downloadCsv } from '../../lib/download';
import type { Store } from '../../store/useStore';

interface Customer {
  key: string;
  name: string;
  phone: string;
  address: string;
  orders: number;
  spent: number;
  lastOrder: string;
  lastTs: number;
}

export const CustomersTab: React.FC<{ store: Store }> = ({ store }) => {
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<'spent' | 'orders' | 'recent'>('spent');

  const customers = useMemo(() => {
    const map = new Map<string, Customer>();
    // orders terbaru di depan → entri pertama = pesanan terakhir
    for (const o of store.orders) {
      const key = normalizePhone(o.buyerPhone) || o.buyerName.toLowerCase();
      const c = map.get(key) ?? {
        key,
        name: o.buyerName,
        phone: o.buyerPhone,
        address: o.buyerAddress,
        orders: 0,
        spent: 0,
        lastOrder: o.createdAt,
        lastTs: o.createdAtTs ?? 0,
      };
      c.orders += 1;
      if (o.status !== 'Dibatalkan' && o.status !== 'Menunggu Konfirmasi') c.spent += o.total;
      map.set(key, c);
    }
    return [...map.values()];
  }, [store.orders]);

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    const f = customers.filter((c) => !q || `${c.name} ${c.phone} ${c.address}`.toLowerCase().includes(q));
    if (sort === 'spent') f.sort((a, b) => b.spent - a.spent);
    if (sort === 'orders') f.sort((a, b) => b.orders - a.orders);
    if (sort === 'recent') f.sort((a, b) => b.lastTs - a.lastTs);
    return f;
  }, [customers, search, sort]);

  return (
    <div className="ks-panel p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex min-w-[200px] flex-1 items-center rounded-xl border border-zinc-200 px-3 focus-within:border-[#DC2626]">
          <Search className="mr-2 h-4 w-4 text-zinc-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, no. HP, kota…"
            aria-label="Cari pelanggan"
            className="w-full bg-transparent py-2 text-xs focus:outline-none"
          />
        </div>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as typeof sort)}
          aria-label="Urutkan"
          className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-700"
        >
          <option value="spent">Belanja terbanyak</option>
          <option value="orders">Pesanan terbanyak</option>
          <option value="recent">Terbaru</option>
        </select>
        <button
          type="button"
          onClick={() =>
            downloadCsv('pelanggan.csv', [
              ['Nama', 'No HP', 'Alamat', 'Jumlah Pesanan', 'Total Belanja', 'Pesanan Terakhir'],
              ...list.map((c) => [c.name, c.phone, c.address, c.orders, c.spent, c.lastOrder]),
            ])
          }
          className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" /> CSV
        </button>
      </div>
      <p className="mb-3 text-[11px] text-zinc-400">
        {customers.length} pelanggan unik (dikelompokkan berdasarkan nomor WhatsApp). Total belanja hanya menghitung pesanan yang sudah jadi (Diproses/Dikirim/Selesai).
      </p>

      <div className="overflow-x-auto rounded-xl border border-zinc-200">
        <table className="w-full min-w-[640px] text-left text-xs">
          <thead className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
            <tr>
              <th className="px-4 py-3">Pelanggan</th>
              <th className="px-4 py-3">Alamat Terakhir</th>
              <th className="px-4 py-3 text-right">Pesanan</th>
              <th className="px-4 py-3 text-right">Total Belanja</th>
              <th className="px-4 py-3 text-right">Kontak</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {list.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-zinc-400">
                  Belum ada pelanggan.
                </td>
              </tr>
            )}
            {list.map((c) => (
              <tr key={c.key} className="hover:bg-zinc-50">
                <td className="px-4 py-3">
                  <div className="font-semibold text-[#141414]">
                    {c.name}
                    {c.orders > 1 && <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-800">LANGGANAN</span>}
                  </div>
                  <div className="text-[11px] text-zinc-500">{c.phone}</div>
                </td>
                <td className="max-w-[260px] px-4 py-3 text-[11px] text-zinc-500">
                  <span className="line-clamp-2">{c.address}</span>
                </td>
                <td className="px-4 py-3 text-right tabular-nums">{c.orders}</td>
                <td className="px-4 py-3 text-right font-bold tabular-nums">{formatRupiah(c.spent)}</td>
                <td className="px-4 py-3 text-right">
                  <a
                    href={waLink(c.phone, `Halo Kak ${c.name}, salam dari ${store.settings.storeName}!`)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100"
                  >
                    <MessageCircle className="h-3.5 w-3.5" /> WA
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
