import React, { useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, Clock, Package, ShoppingBag, TrendingUp, Wallet } from 'lucide-react';
import { COMMITTED_STATUSES, type StoreOrder } from '../../types/shop';
import { formatRupiah } from '../../data/catalog';
import type { Store } from '../../store/useStore';
import { StatusBadge } from '../OrderStatusTimeline';
import { ProductImage } from '../ProductImage';
import type { AdminTab } from './AdminDashboard';

const isPaid = (o: StoreOrder) => COMMITTED_STATUSES.includes(o.status);

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/** "2026-11" */
const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const previousMonth = (key: string) => {
  const [y, m] = key.split('-').map(Number);
  return monthKey(new Date(y, m - 2, 1));
};
/** "2026-11" → "November 2026" */
const monthLabel = (key: string) => {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
};

const compact = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toLocaleString('id-ID', { maximumFractionDigits: 1 })}jt` : n >= 1000 ? `${Math.round(n / 1000)}rb` : String(n);

export const OverviewTab: React.FC<{ store: Store; onNavigate: (t: AdminTab) => void }> = ({ store, onNavigate }) => {
  const { orders, products, settings } = store;
  const [range, setRange] = useState<7 | 14 | 30>(14);
  const [hover, setHover] = useState<number | null>(null);

  const paidOrders = useMemo(() => orders.filter(isPaid), [orders]);

  // Rekap per bulan: "Bulan ini" (mulai dari nol tiap tanggal 1), bulan-bulan sebelumnya, atau semua
  const [period, setPeriod] = useState<string>(() => monthKey(new Date()));
  const months = useMemo(() => {
    const keys = new Set([monthKey(new Date())]);
    for (const o of paidOrders) if (o.createdAtTs) keys.add(monthKey(new Date(o.createdAtTs)));
    return [...keys].sort().reverse();
  }, [paidOrders]);
  const inPeriod = (o: StoreOrder, key: string) => key === 'all' || (o.createdAtTs !== undefined && monthKey(new Date(o.createdAtTs)) === key);
  const periodOrders = useMemo(() => paidOrders.filter((o) => inPeriod(o, period)), [paidOrders, period]);
  const revenue = periodOrders.reduce((s, o) => s + o.total, 0);
  const prevKey = period === 'all' ? null : previousMonth(period);
  const prevRevenue = prevKey ? paidOrders.filter((o) => inPeriod(o, prevKey)).reduce((s, o) => s + o.total, 0) : 0;
  const growth = prevKey && prevRevenue > 0 ? Math.round(((revenue - prevRevenue) / prevRevenue) * 100) : null;
  const periodLabel = period === 'all' ? 'semua waktu' : monthLabel(period);

  const waiting = orders.filter((o) => o.status === 'Menunggu Konfirmasi');
  const toPack = orders.filter((o) => o.status === 'Diproses');
  const aov = periodOrders.length ? revenue / periodOrders.length : 0;
  const lowStock = products.filter((p) => p.stock <= settings.lowStockThreshold).sort((a, b) => a.stock - b.stock);

  const series = useMemo(() => {
    const days: { label: string; key: string; total: number; count: number }[] = [];
    const now = new Date();
    for (let i = range - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      days.push({ label: d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }), key: dayKey(d), total: 0, count: 0 });
    }
    const idx = new Map(days.map((d, i) => [d.key, i]));
    for (const o of paidOrders) {
      if (!o.createdAtTs) continue;
      const i = idx.get(dayKey(new Date(o.createdAtTs)));
      if (i !== undefined) {
        days[i].total += o.total;
        days[i].count += 1;
      }
    }
    return days;
  }, [paidOrders, range]);

  const max = Math.max(1, ...series.map((d) => d.total));
  const rangeTotal = series.reduce((s, d) => s + d.total, 0);

  const topProducts = useMemo(() => {
    const map = new Map<string, { name: string; qty: number; revenue: number; productId?: string }>();
    for (const o of periodOrders)
      for (const i of o.items) {
        const key = i.productId ?? i.name;
        const cur = map.get(key) ?? { name: i.name, qty: 0, revenue: 0, productId: i.productId };
        cur.qty += i.quantity;
        cur.revenue += i.price * i.quantity;
        map.set(key, cur);
      }
    return [...map.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5);
  }, [periodOrders]);

  const kpis = [
    {
      label: 'Omzet (pesanan jadi)',
      value: formatRupiah(revenue),
      icon: Wallet,
      tone: 'bg-emerald-50 text-emerald-600',
      sub:
        growth === null
          ? prevKey
            ? `${monthLabel(prevKey)}: ${formatRupiah(prevRevenue)}`
            : undefined
          : `${growth >= 0 ? '▲' : '▼'} ${Math.abs(growth)}% dari ${monthLabel(prevKey!)}`,
      subTone: growth === null ? 'text-zinc-400' : growth >= 0 ? 'text-emerald-600' : 'text-red-600',
    },
    { label: 'Pesanan jadi', value: String(periodOrders.length), icon: ShoppingBag, tone: 'bg-sky-50 text-sky-600' },
    { label: 'Rata-rata per pesanan', value: formatRupiah(aov), icon: TrendingUp, tone: 'bg-[#FEF2F2] text-[#DC2626]' },
    { label: 'Total produk', value: String(products.length), icon: Package, tone: 'bg-zinc-100 text-zinc-700', sub: 'tidak tergantung periode' },
  ];

  // Sumbu Y: 4 garis bantu
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);

  return (
    <div className="space-y-4">
      {(waiting.length > 0 || toPack.length > 0 || lowStock.length > 0) && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {[
            { n: waiting.length, label: 'menunggu konfirmasi', sub: 'Balas chat WA: cek stok, ongkir & pembayaran', icon: Clock, tab: 'pesanan' as const, cls: 'border-amber-200 bg-amber-50 text-amber-800' },
            { n: toPack.length, label: 'sedang diproses', sub: 'Siapkan packing kayu & kirim', icon: Package, tab: 'pesanan' as const, cls: 'border-sky-200 bg-sky-50 text-sky-800' },
            { n: lowStock.length, label: 'produk stok menipis', sub: `Stok ≤ ${settings.lowStockThreshold} unit`, icon: AlertTriangle, tab: 'produk' as const, cls: 'border-red-200 bg-red-50 text-red-800' },
          ]
            .filter((a) => a.n > 0)
            .map((a) => (
              <button
                key={a.label}
                type="button"
                onClick={() => onNavigate(a.tab)}
                className={`flex items-center gap-3 rounded-2xl border p-4 text-left transition-shadow hover:shadow-md cursor-pointer ${a.cls}`}
              >
                <a.icon className="h-5 w-5 shrink-0" />
                <div className="flex-1">
                  <div className="text-sm font-bold">
                    {a.n} {a.label}
                  </div>
                  <div className="text-[11px] opacity-80">{a.sub}</div>
                </div>
                <ArrowRight className="h-4 w-4" />
              </button>
            ))}
        </div>
      )}

      {/* Periode rekap */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-sm font-extrabold text-[#141414]">
          Rekap <span className="text-[#DC2626]">{periodLabel}</span>
        </h3>
        <div className="flex items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => setPeriod(monthKey(new Date()))}
            className={`rounded-lg px-3 py-1.5 font-semibold cursor-pointer ${period === monthKey(new Date()) ? 'bg-[#141414] text-white' : 'bg-white text-zinc-600 ring-1 ring-zinc-200 hover:bg-zinc-50'}`}
          >
            Bulan ini
          </button>
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            aria-label="Pilih periode rekap"
            className="rounded-lg bg-white px-2 py-1.5 font-semibold text-zinc-700 ring-1 ring-zinc-200 cursor-pointer"
          >
            {months.map((m) => (
              <option key={m} value={m}>
                {monthLabel(m)}
              </option>
            ))}
            <option value="all">Semua waktu</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map((k) => (
          <div key={k.label} className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs text-zinc-500">
              <span>{k.label}</span>
              <span className={`flex h-8 w-8 items-center justify-center rounded-xl ${k.tone}`}>
                <k.icon className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-2 truncate font-display text-xl font-extrabold text-[#141414] sm:text-2xl">{k.value}</div>
            {k.sub && <div className={`mt-0.5 truncate text-[11px] font-semibold ${k.subTone ?? 'text-zinc-400'}`}>{k.sub}</div>}
          </div>
        ))}
      </div>

      {/* Sales chart */}
      <div className="ks-panel p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-extrabold text-[#141414]">Penjualan Harian</h3>
            <p className="text-[11px] text-zinc-500">
              {formatRupiah(rangeTotal)} dari pesanan jadi · {range} hari terakhir
            </p>
          </div>
          <div className="flex rounded-xl bg-zinc-100 p-1 text-xs font-semibold">
            {([7, 14, 30] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`rounded-lg px-3 py-1 cursor-pointer ${range === r ? 'bg-white text-[#141414] shadow-sm' : 'text-zinc-500'}`}
              >
                {r} hari
              </button>
            ))}
          </div>
        </div>

        <div className="relative mt-5 flex h-56 gap-2">
          <div className="flex w-10 flex-col-reverse justify-between pb-6 text-right text-[10px] tabular-nums text-zinc-400">
            {ticks.map((t, i) => (
              <span key={i}>{compact(t)}</span>
            ))}
          </div>
          <div className="relative flex-1">
            <div className="pointer-events-none absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between">
              {ticks.map((_, i) => (
                <div key={i} className={`border-t ${i === ticks.length - 1 ? 'border-zinc-300' : 'border-zinc-100'}`} />
              ))}
            </div>
            <div className="absolute inset-x-0 top-0 bottom-6 flex items-end gap-[2px]" onMouseLeave={() => setHover(null)}>
              {series.map((d, i) => (
                <div
                  key={d.key}
                  className="relative flex h-full flex-1 items-end"
                  onMouseEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  tabIndex={0}
                  aria-label={`${d.label}: ${formatRupiah(d.total)}, ${d.count} pesanan`}
                >
                  <div
                    className={`w-full rounded-t-[4px] transition-colors ${hover === i ? 'bg-[#B91C1C]' : 'bg-[#DC2626]'}`}
                    style={{ height: d.total ? `${Math.max(2, (d.total / max) * 100)}%` : '0%' }}
                  />
                  {hover === i && (
                    <div
                      className={`pointer-events-none absolute bottom-full z-10 mb-2 whitespace-nowrap rounded-lg bg-[#141414] px-2.5 py-1.5 text-[11px] text-white shadow-lg ${
                        i > series.length / 2 ? 'right-0' : 'left-0'
                      }`}
                    >
                      <div className="font-semibold">{d.label}</div>
                      <div className="tabular-nums">{formatRupiah(d.total)}</div>
                      <div className="text-zinc-400">{d.count} pesanan</div>
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className="absolute inset-x-0 bottom-0 flex h-5 gap-[2px] text-[10px] text-zinc-400">
              {series.map((d, i) => (
                <span key={d.key} className="flex-1 truncate text-center">
                  {i % Math.ceil(series.length / 7) === 0 || i === series.length - 1 ? d.label : ''}
                </span>
              ))}
            </div>
          </div>
        </div>
        {rangeTotal === 0 && (
          <p className="mt-2 text-center text-[11px] text-zinc-400">Belum ada pesanan jadi dalam rentang ini.</p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="ks-panel p-5">
          <h3 className="font-display text-sm font-extrabold text-[#141414]">
            Produk Terlaris <span className="font-normal text-zinc-400">· {periodLabel}</span>
          </h3>
          <div className="mt-3 space-y-2.5">
            {topProducts.length === 0 && <p className="text-xs text-zinc-400">Belum ada data penjualan.</p>}
            {topProducts.map((t, i) => (
              <div key={t.name} className="text-xs">
                <div className="flex justify-between gap-3">
                  <span className="line-clamp-1 font-semibold text-zinc-700">
                    {i + 1}. {t.name}
                  </span>
                  <span className="shrink-0 tabular-nums text-zinc-500">
                    {t.qty} pcs · <strong className="text-[#141414]">{formatRupiah(t.revenue)}</strong>
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-zinc-100">
                  <div className="h-full rounded-full bg-[#DC2626]" style={{ width: `${(t.revenue / topProducts[0].revenue) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="ks-panel p-5">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-extrabold text-[#141414]">Pesanan Terbaru</h3>
            <button type="button" onClick={() => onNavigate('pesanan')} className="text-xs font-semibold text-[#DC2626] hover:underline cursor-pointer">
              Lihat semua
            </button>
          </div>
          <div className="mt-3 divide-y divide-zinc-100">
            {orders.length === 0 && <p className="text-xs text-zinc-400">Belum ada pesanan.</p>}
            {orders.slice(0, 6).map((o) => (
              <div key={o.id} className="flex items-center justify-between gap-3 py-2 text-xs">
                <div className="min-w-0">
                  <div className="font-bold text-[#141414]">
                    {o.id} <span className="font-normal text-zinc-400">· {o.buyerName}</span>
                  </div>
                  <div className="text-[11px] text-zinc-400">{o.createdAt}</div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="font-bold tabular-nums">{formatRupiah(o.total)}</span>
                  <StatusBadge status={o.status} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {lowStock.length > 0 && (
        <div className="ks-panel p-5">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 font-display text-sm font-extrabold text-[#141414]">
              <AlertTriangle className="h-4 w-4 text-amber-600" /> Perlu Restok
            </h3>
            <button type="button" onClick={() => onNavigate('produk')} className="text-xs font-semibold text-[#DC2626] hover:underline cursor-pointer">
              Kelola stok
            </button>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {lowStock.slice(0, 6).map((p) => (
              <div key={p.id} className="flex items-center gap-3 rounded-xl border border-zinc-100 p-2.5 text-xs">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-zinc-50">
                  <ProductImage imageUrl={p.imageUrl} visual={p.visual} alt={p.name} fallbackSize="sm" className="!h-9 !w-9" />
                </div>
                <span className="line-clamp-1 flex-1 font-semibold text-zinc-700">{p.name}</span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${p.stock === 0 ? 'stock-out' : 'stock-low'}`}>
                  {p.stock === 0 ? 'Habis' : `Sisa ${p.stock}`}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
