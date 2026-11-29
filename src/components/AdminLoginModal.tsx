import React, { useState } from 'react';
import { X, Lock, User, Eye, EyeOff, AlertCircle, Loader2 } from 'lucide-react';
import type { StoreSettings } from '../types/shop';

interface AdminLoginModalProps {
  isOpen: boolean;
  settings: StoreSettings;
  onLogin: (username: string, password: string) => Promise<void>;
  onClose: () => void;
  onLoginSuccess: () => void;
}

export const AdminLoginModal: React.FC<AdminLoginModalProps> = ({ isOpen, settings, onLogin, onClose, onLoginSuccess }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await onLogin(username, password);
      setPassword('');
      onLoginSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Masuk Seller Centre"
        className="relative w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shopee-gradient relative overflow-hidden px-6 py-5 text-white">
          <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-red-500/15" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="absolute right-3.5 top-3.5 rounded-full p-1.5 text-white/80 hover:bg-white/20 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
          <div className="relative z-10 flex items-center gap-3.5 pr-8">
            <img src="/logo-kicau-series.png" alt="" className="h-12 w-12 shrink-0 rounded-full object-cover ring-2 ring-red-500 shadow" />
            <div>
              <h2 className="font-display text-lg font-extrabold leading-tight">{settings.storeName} Seller Centre</h2>
              <p className="mt-0.5 text-xs text-white/80">Kelola produk, pesanan, voucher & toko</p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {error && (
            <div role="alert" className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label htmlFor="adm-user" className="mb-1.5 block text-xs font-bold text-gray-700">Username</label>
            <div className="flex items-center rounded-xl border border-zinc-200 bg-white px-3.5 focus-within:border-[#DC2626] focus-within:ring-2 focus-within:ring-[#DC2626]/15">
              <User className="mr-2.5 h-4 w-4 shrink-0 text-gray-400" />
              <input
                id="adm-user"
                required
                autoFocus
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full bg-transparent py-2.5 text-sm text-[#141414] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="adm-pass" className="mb-1.5 block text-xs font-bold text-gray-700">Password</label>
            <div className="flex items-center rounded-xl border border-zinc-200 bg-white px-3.5 focus-within:border-[#DC2626] focus-within:ring-2 focus-within:ring-[#DC2626]/15">
              <Lock className="mr-2.5 h-4 w-4 shrink-0 text-gray-400" />
              <input
                id="adm-pass"
                required
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-transparent py-2.5 text-sm text-[#141414] focus:outline-none"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                onClick={() => setShowPassword((p) => !p)}
                className="ml-2 shrink-0 text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button type="submit" disabled={busy} className="btn-primary w-full rounded-xl py-3 text-sm disabled:opacity-60">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            Masuk ke Seller Centre
          </button>
          <p className="text-center text-[11px] text-gray-400">Password bisa diganti di menu Pengaturan setelah masuk.</p>
        </form>
      </div>
    </div>
  );
};
