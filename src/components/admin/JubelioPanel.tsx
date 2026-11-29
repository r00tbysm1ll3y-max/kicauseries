import React, { useEffect, useState } from 'react';
import { CheckCircle2, Link2, Loader2, PlugZap, RefreshCw, XCircle } from 'lucide-react';
import { api, type JubelioSampleResult, type JubelioStatus } from '../../lib/api';
import type { Store } from '../../store/useStore';
import { formatRupiah } from '../../data/catalog';
import { useConfirm } from '../ui/confirm-context';

const fmtTime = (iso?: string) => (iso ? new Date(iso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '—');

export const JubelioPanel: React.FC<{ store: Store }> = ({ store }) => {
  const confirm = useConfirm();
  const [status, setStatus] = useState<JubelioStatus | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [sampleText, setSampleText] = useState('');
  const [sampleResult, setSampleResult] = useState<JubelioSampleResult | null>(null);
  const [sampleError, setSampleError] = useState('');
  const [showSample, setShowSample] = useState(false);

  useEffect(() => {
    api.admin.jubelioStatus().then(setStatus).catch(() => setStatus({ configured: false }));
  }, []);

  const syncNow = async () => {
    setSyncing(true);
    try {
      const s = await store.jubelioSync();
      setStatus(s);
      store.showToast(s.lastOk ? 'Sinkron Jubelio selesai.' : `Sinkron gagal: ${s.lastError}`, s.lastOk ? 'success' : 'error');
    } catch (e) {
      store.showToast(e instanceof Error ? e.message : 'Sinkron gagal.', 'error');
    } finally {
      setSyncing(false);
    }
  };

  const testSample = async (dryRun: boolean) => {
    setSampleError('');
    setSampleResult(null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(sampleText);
    } catch {
      setSampleError('Format JSON tidak valid. Tempel respons mentah dari API Jubelio (daftar produk).');
      return;
    }
    const items = Array.isArray(parsed) ? parsed : parsed;
    if (!dryRun) {
      const ok = await confirm({
        title: 'Simpan hasil ke katalog?',
        message: 'Produk dari contoh data akan ditambahkan / diperbarui di katalog web.',
        confirmLabel: 'Simpan',
      });
      if (!ok) return;
    }
    try {
      const r = await api.admin.jubelioSample(items, dryRun);
      setSampleResult(r);
      if (!dryRun) {
        await store.reload();
        store.showToast(`${r.created} produk baru, ${r.updated} diperbarui.`);
      }
    } catch (e) {
      setSampleError(e instanceof Error ? e.message : 'Gagal memproses contoh data.');
    }
  };

  return (
    <div className="ks-panel p-5 lg:col-span-2">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
            <PlugZap className="h-4 w-4" />
          </div>
          <div>
            <h3 className="font-display text-sm font-extrabold text-[#141414]">Integrasi Jubelio</h3>
            <p className="text-[11px] text-zinc-500">Sinkron otomatis produk, harga & stok dari Jubelio, dan kirim pesanan yang sudah deal ke Jubelio.</p>
          </div>
        </div>
        {status === null ? (
          <Loader2 className="h-4 w-4 animate-spin text-zinc-400" />
        ) : status.configured ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" /> Terhubung (tiap {status.syncMinutes} menit)
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2.5 py-1 text-[11px] font-bold text-zinc-500">
            <XCircle className="h-3.5 w-3.5" /> Belum diaktifkan
          </span>
        )}
      </div>

      {status && !status.configured && (
        <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 text-xs text-zinc-600">
          <div className="font-bold text-zinc-800">Cara mengaktifkan</div>
          <ol className="mt-1.5 list-decimal space-y-1 pl-4">
            <li>
              Salin file <code className="rounded bg-white px-1">.env.example</code> menjadi <code className="rounded bg-white px-1">.env</code> di folder web.
            </li>
            <li>
              Isi <code className="rounded bg-white px-1">JUBELIO_EMAIL</code> dan <code className="rounded bg-white px-1">JUBELIO_PASSWORD</code> (akun Jubelio dengan akses API).
            </li>
            <li>Jalankan ulang server. Produk & stok akan tersinkron otomatis.</li>
          </ol>
          <p className="mt-2 text-[11px] text-zinc-500">
            Siapkan dari sekarang: isi <strong>SKU</strong> produk di web sama persis dengan SKU di Jubelio agar produk yang sudah ada otomatis
            tersambung (tidak dobel).
          </p>
        </div>
      )}

      {status?.configured && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-zinc-200 p-3 text-xs">
            <div className="text-zinc-500">Sinkron terakhir</div>
            <div className="mt-0.5 font-bold text-[#141414]">{fmtTime(status.lastSyncAt)}</div>
            {status.lastSyncAt && (
              <div className={`mt-0.5 text-[11px] font-semibold ${status.lastOk ? 'text-emerald-600' : 'text-red-600'}`}>
                {status.lastOk ? 'Berhasil' : 'Gagal'}
              </div>
            )}
          </div>
          <div className="rounded-xl border border-zinc-200 p-3 text-xs">
            <div className="text-zinc-500">Hasil</div>
            {status.lastResult ? (
              <div className="mt-0.5 text-[#141414]">
                {status.lastResult.total} produk · <strong>{status.lastResult.created}</strong> baru · <strong>{status.lastResult.updated}</strong>{' '}
                diperbarui · <strong>{status.lastResult.hidden}</strong> disembunyikan
              </div>
            ) : (
              <div className="mt-0.5 text-zinc-400">Belum ada</div>
            )}
          </div>
          <div className="flex items-center justify-end">
            <button type="button" onClick={syncNow} disabled={syncing || status.running} className="btn-primary py-2 text-xs disabled:opacity-60">
              {syncing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              Sinkron sekarang
            </button>
          </div>
          {status.lastError && !status.lastOk && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-[11px] text-red-700 sm:col-span-3">{status.lastError}</p>
          )}
        </div>
      )}

      <div className="mt-4 border-t border-zinc-100 pt-3">
        <button
          type="button"
          onClick={() => setShowSample((s) => !s)}
          className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-600 hover:text-[#DC2626] cursor-pointer"
        >
          <Link2 className="h-3.5 w-3.5" /> {showSample ? 'Tutup' : 'Uji pemetaan data'} (tempel contoh data produk dari API Jubelio)
        </button>
        {showSample && (
          <div className="mt-3 space-y-2">
            <textarea
              rows={6}
              value={sampleText}
              onChange={(e) => setSampleText(e.target.value)}
              placeholder='[{"item_group_id": 123, "item_name": "Kerodong Murai", "variants": [{"item_id": 456, "item_code": "KRD-01", "sell_price": 150000, "available_qty": 12}]}]'
              aria-label="Contoh data Jubelio"
              className="ks-input resize-y font-mono text-[11px]"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => testSample(true)}
                disabled={!sampleText.trim()}
                className="rounded-xl border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 cursor-pointer"
              >
                Lihat hasil (tidak disimpan)
              </button>
              <button
                type="button"
                onClick={() => testSample(false)}
                disabled={!sampleText.trim()}
                className="rounded-xl bg-[#141414] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#DC2626] disabled:opacity-50 cursor-pointer"
              >
                Simpan ke katalog
              </button>
            </div>
            {sampleError && <p className="text-[11px] font-semibold text-red-600">{sampleError}</p>}
            {sampleResult && (
              <div className="rounded-xl border border-zinc-200 p-3 text-xs">
                <div className="mb-2 text-zinc-600">
                  {sampleResult.total} data · <strong>{sampleResult.created}</strong> akan/telah dibuat · <strong>{sampleResult.updated}</strong> cocok
                  dengan produk yang ada{sampleResult.skipped.length ? ` · ${sampleResult.skipped.length} dilewati` : ''}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[520px] text-left text-[11px]">
                    <thead className="text-zinc-400">
                      <tr>
                        <th className="py-1">Nama</th>
                        <th>SKU</th>
                        <th>Kategori</th>
                        <th>Harga</th>
                        <th>Stok</th>
                        <th>Varian</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {sampleResult.preview?.map((p) => (
                        <tr key={p.id}>
                          <td className="py-1 pr-2 font-semibold text-[#141414]">{p.name}</td>
                          <td className="pr-2 font-mono">{p.sku ?? '—'}</td>
                          <td className="pr-2">{p.category}</td>
                          <td className="pr-2">{formatRupiah(p.price)}</td>
                          <td className="pr-2">{p.stock}</td>
                          <td>{p.variants.join(', ')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {sampleResult.skipped.map((s) => (
                  <p key={s.externalId} className="mt-1 text-[11px] text-amber-700">
                    Dilewati {s.externalId}: {s.reason}
                  </p>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
