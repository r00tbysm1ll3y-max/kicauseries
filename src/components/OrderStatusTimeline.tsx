import React from 'react';
import { CheckCircle2, CircleDot, Clock, Package, Truck, XCircle } from 'lucide-react';
import type { OrderStatus, StoreOrder } from '../types/shop';

const FLOW: { status: OrderStatus; label: string; icon: React.ElementType }[] = [
  { status: 'Menunggu Konfirmasi', label: 'Dikonfirmasi', icon: Clock },
  { status: 'Diproses', label: 'Diproses', icon: Package },
  { status: 'Dikirim', label: 'Dikirim', icon: Truck },
  { status: 'Selesai', label: 'Selesai', icon: CheckCircle2 },
];

export const STATUS_STYLE: Record<OrderStatus, string> = {
  'Menunggu Konfirmasi': 'bg-amber-50 text-amber-700 border-amber-200',
  Diproses: 'bg-sky-50 text-sky-700 border-sky-200',
  Dikirim: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Selesai: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Dibatalkan: 'bg-zinc-100 text-zinc-500 border-zinc-200',
};

export const StatusBadge: React.FC<{ status: OrderStatus }> = ({ status }) => (
  <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${STATUS_STYLE[status]}`}>
    {status}
  </span>
);

export const OrderStatusTimeline: React.FC<{ order: Pick<StoreOrder, 'status' | 'history'> }> = ({ order }) => {
  if (order.status === 'Dibatalkan') {
    return (
      <div className="flex items-center gap-2 rounded-xl bg-zinc-100 px-3 py-2.5 text-xs font-semibold text-zinc-600">
        <XCircle className="h-4 w-4" /> Pesanan ini dibatalkan.
      </div>
    );
  }
  const currentIdx = FLOW.findIndex((f) => f.status === order.status);
  return (
    <div>
      <div className="flex items-start">
        {FLOW.map((step, i) => {
          const done = i < currentIdx || (i === currentIdx && order.status === 'Selesai');
          const current = i === currentIdx && order.status !== 'Selesai';
          const Icon = done ? CheckCircle2 : current ? CircleDot : step.icon;
          return (
            <React.Fragment key={step.status}>
              <div className="flex w-16 shrink-0 flex-col items-center text-center">
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-full ${
                    done ? 'bg-emerald-500 text-white' : current ? 'bg-[#DC2626] text-white ring-4 ring-[#DC2626]/15' : 'bg-gray-100 text-gray-400'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <span className={`mt-1.5 text-[10px] font-bold ${done || current ? 'text-[#141414]' : 'text-gray-400'}`}>
                  {i === 0 && current ? 'Menunggu Konfirmasi' : step.label}
                </span>
              </div>
              {i < FLOW.length - 1 && (
                <div className={`mt-4 h-0.5 flex-1 rounded ${i < currentIdx ? 'bg-emerald-500' : 'bg-gray-200'}`} />
              )}
            </React.Fragment>
          );
        })}
      </div>
      {order.history && order.history.length > 0 && (
        <ol className="mt-4 space-y-2 border-l-2 border-gray-100 pl-4">
          {[...order.history].reverse().map((h, i) => (
            <li key={i} className="relative text-[11px]">
              <span className={`absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full ${i === 0 ? 'bg-[#DC2626]' : 'bg-gray-300'}`} />
              <div className="font-semibold text-[#141414]">{h.status}</div>
              <div className="text-gray-400">
                {h.at}
                {h.note ? ` · ${h.note}` : ''}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
};
