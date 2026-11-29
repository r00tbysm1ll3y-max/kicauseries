import React, { useCallback, useEffect, useState } from 'react';
import { HardDrive, Loader2, RefreshCw, Sparkles } from 'lucide-react';
import { api, type StorageStats } from '../../lib/api';
import { formatBytes } from '../../lib/image';
import type { Store } from '../../store/useStore';
import { useConfirm } from '../ui/confirm-context';

const KIND_LABEL: Record<string, string> = {
  'vercel-blob': 'Vercel Blob',
  supabase: 'Supabase Storage',
  local: 'Folder server (data/uploads)',
};

/** Isi penyimpanan foto & video + tombol bersihkan file yang tidak dipakai produk mana pun */
export const StoragePanel: React.FC<{ store: Store }> = ({ store }) => {
  const confirm = useConfirm();
  const [stats, setStats] = useState<StorageStats | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const { showToast } = store;

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setStats(await api.admin.storage());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal membaca penyimpanan.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const cleanup = async () => {
    if (!stats?.supported) return;
    const ok = await confirm({
      title: 'Bersihkan file tidak terpakai?',
      message: `${stats.unusedFiles} file (${formatBytes(stats.unusedBytes)}) tidak dipakai produk mana pun akan dihapus permanen dari penyimpanan. File yang diunggah kurang dari 1 jam lalu dilewati.`,
      confirmLabel: 'Hapus file',
      danger: true,
    });
    if (!ok) return;
    setCleaning(true);
    try {
      const r = await api.admin.storageCleanup();
      setStats(r.stats);
      showToast(r.removed ? `${r.removed} file dihapus · hemat ${formatBytes(r.freedBytes)}` : 'Tidak ada file yang perlu dihapus.');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Gagal membersihkan penyimpanan.', 'error');
    } finally {
      setCleaning(false);
    }
  };

  return (
    <div className="ks-panel p-5">
      <div className="mb-4 flex items-start justify-between gap-2.5">
        <div className="flex items-start gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FEF2F2] text-[#DC2626]">
            <HardDrive className="h-4 w-4" />
          </div>
          <div>
            <h3 className="font-display text-sm font-extrabold text-[#141414]">Penyimpanan Foto & Video</h3>
            <p className="text-[11px] text-zinc-500">
              Foto & video dikompres otomatis saat diunggah. File ikut terhapus saat produk dihapus atau fotonya diganti.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          aria-label="Muat ulang"
          className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 cursor-pointer"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {error && <p className="text-xs font-semibold text-red-600">{error}</p>}
      {!stats && !error && (
        <div className="flex items-center gap-2 text-xs text-zinc-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Membaca penyimpanan…
        </div>
      )}
      {stats && !stats.supported && (
        <p className="text-xs text-zinc-500">Penyimpanan: {KIND_LABEL[stats.kind] ?? stats.kind}. Rincian isi tidak tersedia.</p>
      )}
      {stats?.supported && (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-zinc-50 p-2.5">
              <div className="font-display text-base font-extrabold text-[#141414]">{formatBytes(stats.bytes)}</div>
              <div className="text-[10px] text-zinc-500">terpakai</div>
            </div>
            <div className="rounded-xl bg-zinc-50 p-2.5">
              <div className="font-display text-base font-extrabold text-[#141414]">{stats.images}</div>
              <div className="text-[10px] text-zinc-500">foto</div>
            </div>
            <div className="rounded-xl bg-zinc-50 p-2.5">
              <div className="font-display text-base font-extrabold text-[#141414]">{stats.videos}</div>
              <div className="text-[10px] text-zinc-500">video</div>
            </div>
          </div>
          <p className="text-[11px] text-zinc-500">
            Lokasi: <strong className="text-zinc-700">{KIND_LABEL[stats.kind] ?? stats.kind}</strong>. Foto katalog bawaan (106 produk awal) ikut
            di dalam website, tidak memakai kuota ini.
          </p>
          {stats.unusedFiles > 0 ? (
            <button
              type="button"
              onClick={() => void cleanup()}
              disabled={cleaning}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-60 cursor-pointer"
            >
              {cleaning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              Bersihkan {stats.unusedFiles} file tidak terpakai ({formatBytes(stats.unusedBytes)})
            </button>
          ) : (
            <p className="rounded-xl bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-700">✓ Semua file dipakai produk — tidak ada sampah.</p>
          )}
        </div>
      )}
    </div>
  );
};
