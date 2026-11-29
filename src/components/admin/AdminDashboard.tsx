import React, { useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  LogOut,
  Menu,
  MessageSquareText,
  Package,
  Palette,
  Settings,
  ShoppingBag,
  TicketPercent,
  Users,
  X,
} from 'lucide-react';
import type { Store } from '../../store/useStore';
import { OverviewTab } from './OverviewTab';
import { ProductsTab } from './ProductsTab';
import { OrdersTab } from './OrdersTab';
import { VouchersTab } from './VouchersTab';
import { ReviewsTab } from './ReviewsTab';
import { CustomersTab } from './CustomersTab';
import { SettingsTab } from './SettingsTab';

export type AdminTab = 'ringkasan' | 'produk' | 'pesanan' | 'custom' | 'voucher' | 'ulasan' | 'pelanggan' | 'pengaturan';

interface AdminDashboardProps {
  store: Store;
  onBackToStore: () => void;
  onLogout: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ store, onBackToStore, onLogout }) => {
  const [tab, setTab] = useState<AdminTab>('ringkasan');
  const [navOpen, setNavOpen] = useState(false);
  const { products, orders, settings } = store;

  const pendingOrders = orders.filter((o) => o.status === 'Menunggu Konfirmasi' || o.status === 'Diproses').length;
  const customActive = orders.filter(
    (o) => o.items.some((i) => i.isCustom) && o.status !== 'Selesai' && o.status !== 'Dibatalkan'
  ).length;
  const lowStock = products.filter((p) => p.stock <= settings.lowStockThreshold).length;
  const reviewCount = products.reduce((s, p) => s + p.reviews.length, 0);

  const NAV: { id: AdminTab; label: string; icon: React.ElementType; badge?: number; warn?: boolean }[] = [
    { id: 'ringkasan', label: 'Ringkasan', icon: BarChart3 },
    { id: 'pesanan', label: 'Pesanan', icon: ShoppingBag, badge: pendingOrders, warn: pendingOrders > 0 },
    { id: 'custom', label: 'Antrean Custom', icon: Palette, badge: customActive },
    { id: 'produk', label: 'Produk & Stok', icon: Package, badge: lowStock, warn: lowStock > 0 },
    { id: 'voucher', label: 'Voucher', icon: TicketPercent },
    { id: 'ulasan', label: 'Ulasan', icon: MessageSquareText, badge: reviewCount },
    { id: 'pelanggan', label: 'Pelanggan', icon: Users },
    { id: 'pengaturan', label: 'Pengaturan', icon: Settings },
  ];

  const go = (t: AdminTab) => {
    setTab(t);
    setNavOpen(false);
    window.scrollTo({ top: 0 });
  };

  const current = NAV.find((n) => n.id === tab)!;

  const nav = (
    <nav className="space-y-1">
      {NAV.map((n) => {
        const active = tab === n.id;
        return (
          <button
            key={n.id}
            type="button"
            onClick={() => go(n.id)}
            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition-colors cursor-pointer ${
              active ? 'bg-[#DC2626] text-white shadow-sm' : 'text-zinc-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <n.icon className="h-4 w-4 shrink-0" />
            <span className="flex-1">{n.label}</span>
            {n.badge ? (
              <span
                className={`min-w-[22px] rounded-full px-1.5 py-0.5 text-center text-[10px] font-black ${
                  active ? 'bg-white text-[#DC2626]' : n.warn ? 'bg-amber-400 text-[#141414]' : 'bg-white/15 text-white'
                }`}
              >
                {n.badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </nav>
  );

  const sidebarFooter = (
    <div className="space-y-1 border-t border-white/10 pt-3">
      <button
        type="button"
        onClick={onBackToStore}
        className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold text-zinc-300 hover:bg-white/10 hover:text-white cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" /> Lihat Toko
      </button>
      <button
        type="button"
        onClick={onLogout}
        className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold text-zinc-300 hover:bg-white/10 hover:text-white cursor-pointer"
      >
        <LogOut className="h-4 w-4" /> Keluar
      </button>
    </div>
  );

  const brand = (
    <div className="flex items-center gap-2.5 px-1">
      <img src="/logo-kicau-series.png" alt="" className="h-9 w-9 rounded-full object-cover ring-2 ring-[#DC2626]" />
      <div className="leading-tight">
        <div className="font-display text-sm font-extrabold text-white">{settings.storeName}</div>
        <div className="text-[10px] font-semibold uppercase tracking-widest text-zinc-400">Seller Centre</div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F4F4F5]">
      {/* Sidebar desktop */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col gap-5 bg-[#141414] p-4 lg:flex">
        {brand}
        <div className="flex-1 overflow-y-auto">{nav}</div>
        {sidebarFooter}
      </aside>

      {/* Sidebar mobile */}
      {navOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 lg:hidden" onClick={() => setNavOpen(false)}>
          <aside
            className="flex h-full w-64 flex-col gap-5 bg-[#141414] p-4 slide-in-right"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              {brand}
              <button type="button" aria-label="Tutup menu" onClick={() => setNavOpen(false)} className="p-1 text-zinc-400 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{nav}</div>
            {sidebarFooter}
          </aside>
        </div>
      )}

      <div className="lg:pl-60">
        <header className="sticky top-0 z-20 border-b border-zinc-200 bg-white/90 backdrop-blur">
          <div className="flex items-center gap-3 px-4 py-3 sm:px-6">
            <button
              type="button"
              aria-label="Buka menu"
              onClick={() => setNavOpen(true)}
              className="rounded-lg border border-zinc-200 p-2 text-zinc-700 lg:hidden cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0 flex-1">
              <h1 className="flex items-center gap-2 font-display text-base font-extrabold text-[#141414] sm:text-lg">
                <current.icon className="h-5 w-5 text-[#DC2626]" />
                {current.label}
              </h1>
            </div>
            <button
              type="button"
              onClick={onBackToStore}
              className="hidden items-center gap-1.5 rounded-xl border border-zinc-200 px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 sm:inline-flex cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Lihat Toko
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-5 pb-16 sm:px-6">
          {tab === 'ringkasan' && <OverviewTab store={store} onNavigate={go} />}
          {tab === 'produk' && <ProductsTab store={store} />}
          {tab === 'pesanan' && <OrdersTab store={store} customOnly={false} />}
          {tab === 'custom' && <OrdersTab store={store} customOnly />}
          {tab === 'voucher' && <VouchersTab store={store} />}
          {tab === 'ulasan' && <ReviewsTab store={store} />}
          {tab === 'pelanggan' && <CustomersTab store={store} />}
          {tab === 'pengaturan' && <SettingsTab store={store} />}
        </main>
      </div>
    </div>
  );
};
