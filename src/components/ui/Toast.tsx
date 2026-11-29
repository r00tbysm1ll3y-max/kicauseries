import React from 'react';
import { CheckCircle2, Info, XCircle } from 'lucide-react';
import type { ToastState } from '../../store/useStore';

export const Toast: React.FC<{ toast: ToastState | null }> = ({ toast }) => {
  if (!toast) return null;
  const Icon = toast.kind === 'error' ? XCircle : toast.kind === 'info' ? Info : CheckCircle2;
  const color =
    toast.kind === 'error' ? 'text-red-400' : toast.kind === 'info' ? 'text-sky-300' : 'text-emerald-400';
  return (
    <div
      key={toast.id}
      role="status"
      aria-live="polite"
      className="fixed bottom-20 left-1/2 z-[80] flex max-w-[92vw] -translate-x-1/2 items-center gap-2 rounded-full bg-[#141414]/95 px-4 py-2.5 text-xs font-semibold text-white shadow-xl backdrop-blur fade-up sm:bottom-6"
    >
      <Icon className={`h-4 w-4 shrink-0 ${color}`} />
      <span className="truncate">{toast.message}</span>
    </div>
  );
};
