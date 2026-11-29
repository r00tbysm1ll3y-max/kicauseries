import React, { useRef, useState } from 'react';
import { Database, Download, KeyRound, Megaphone, RotateCcw, Save, Store as StoreIcon, Upload } from 'lucide-react';
import type { BackupData, StoreSettings } from '../../types/shop';
import { downloadFile } from '../../lib/download';
import type { Store } from '../../store/useStore';
import { useConfirm } from '../ui/confirm-context';
import { JubelioPanel } from './JubelioPanel';
import { StoragePanel } from './StoragePanel';

const Section: React.FC<{ icon: React.ElementType; title: string; desc?: string; children: React.ReactNode }> = ({ icon: Icon, title, desc, children }) => (
  <div className="ks-panel p-5">
    <div className="mb-4 flex items-start gap-2.5">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FEF2F2] text-[#DC2626]">
        <Icon className="h-4 w-4" />
      </div>
      <div>
        <h3 className="font-display text-sm font-extrabold text-[#141414]">{title}</h3>
        {desc && <p className="text-[11px] text-zinc-500">{desc}</p>}
      </div>
    </div>
    {children}
  </div>
);

const Field: React.FC<{ label: string; children: React.ReactNode; className?: string }> = ({ label, children, className = '' }) => (
  <label className={`block text-xs ${className}`}>
    <span className="text-[11px] font-bold text-zinc-600">{label}</span>
    <div className="mt-1">{children}</div>
  </label>
);

export const SettingsTab: React.FC<{ store: Store }> = ({ store }) => {
  const confirm = useConfirm();
  const [s, setS] = useState<StoreSettings>(store.settings);
  const [curPass, setCurPass] = useState('');
  const [newUser, setNewUser] = useState(store.adminUsername);
  const [newPass, setNewPass] = useState('');
  const [newPass2, setNewPass2] = useState('');
  const [passMsg, setPassMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [legacy, setLegacy] = useState(() => store.readLegacyData());
  const fileRef = useRef<HTMLInputElement>(null);

  const dirty = JSON.stringify(s) !== JSON.stringify(store.settings);
  const text = (k: keyof StoreSettings) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setS((p) => ({ ...p, [k]: e.target.value }));
  const num = (k: keyof StoreSettings) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setS((p) => ({ ...p, [k]: Math.max(0, Number(e.target.value) || 0) }));

  const save = () => void store.saveSettings(s);

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUser.trim()) return setPassMsg({ ok: false, text: 'Username tidak boleh kosong.' });
    if (newPass && newPass.length < 8) return setPassMsg({ ok: false, text: 'Password baru minimal 8 karakter.' });
    if (newPass !== newPass2) return setPassMsg({ ok: false, text: 'Konfirmasi password tidak sama.' });
    try {
      await store.changeAccount(curPass, newUser.trim(), newPass);
      setCurPass('');
      setNewPass('');
      setNewPass2('');
      setPassMsg({ ok: true, text: 'Akun admin diperbarui.' });
    } catch (err) {
      setPassMsg({ ok: false, text: err instanceof Error ? err.message : 'Gagal memperbarui akun.' });
    }
  };

  const exportBackup = async () => {
    try {
      const data = await store.exportBackup();
      downloadFile(`backup-toko-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2), 'application/json');
    } catch (err) {
      store.showToast(err instanceof Error ? err.message : 'Gagal mengunduh backup.', 'error');
    }
  };

  const restore = async (data: BackupData, sourceLabel: string) => {
    const ok = await confirm({
      title: 'Pulihkan data?',
      message: `Produk (${data.products?.length ?? 0}), pesanan (${data.orders?.length ?? 0}) dan voucher (${data.vouchers?.length ?? 0}) di server akan diganti dengan isi ${sourceLabel}.`,
      confirmLabel: 'Pulihkan',
      danger: true,
    });
    if (!ok) return false;
    await store.importBackup(data);
    if (data.settings) setS({ ...store.settings, ...data.settings });
    return true;
  };

  const importBackup = async (file: File) => {
    try {
      await restore(JSON.parse(await file.text()) as BackupData, `file "${file.name}"`);
    } catch (err) {
      store.showToast(err instanceof Error ? err.message : 'File backup tidak valid.', 'error');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const importLegacy = async () => {
    if (!legacy) return;
    try {
      if (await restore(legacy, 'data lama yang tersimpan di browser ini')) {
        store.clearLegacyData();
        setLegacy(null);
      }
    } catch (err) {
      store.showToast(err instanceof Error ? err.message : 'Gagal mengimpor data lama.', 'error');
    }
  };

  return (
    <div className="space-y-4 pb-16">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Section icon={StoreIcon} title="Profil Toko" desc="Tampil di header, footer, invoice & pesan WhatsApp">
          <div className="grid grid-cols-1 gap-3">
            <Field label="Nama Toko">
              <input value={s.storeName} onChange={text('storeName')} className="ks-input text-xs" />
            </Field>
            <Field label="Tagline">
              <input value={s.tagline} onChange={text('tagline')} className="ks-input text-xs" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="No. WhatsApp Admin">
                <input value={s.whatsapp} onChange={text('whatsapp')} className="ks-input text-xs" />
              </Field>
              <Field label="Batas Stok Menipis">
                <input type="number" min={0} value={s.lowStockThreshold} onChange={num('lowStockThreshold')} className="ks-input text-xs" />
              </Field>
            </div>
            <Field label="Alamat Toko">
              <input value={s.address} onChange={text('address')} className="ks-input text-xs" />
            </Field>
          </div>
        </Section>

        <Section icon={Megaphone} title="Pengumuman & Media Sosial">
          <div className="space-y-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-zinc-700">
              <input
                type="checkbox"
                checked={s.showAnnouncement}
                onChange={(e) => setS((p) => ({ ...p, showAnnouncement: e.target.checked }))}
                className="h-4 w-4 accent-[#DC2626]"
              />
              Tampilkan bar pengumuman di atas toko
            </label>
            <Field label="Teks Pengumuman">
              <input value={s.announcement} onChange={text('announcement')} className="ks-input text-xs" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              {(['instagram', 'tiktok', 'facebook', 'tokopedia', 'linktree'] as const).map((k) => (
                <Field key={k} label={k[0].toUpperCase() + k.slice(1)}>
                  <input value={s[k]} onChange={text(k)} placeholder="https://…" className="ks-input text-xs" />
                </Field>
              ))}
            </div>
          </div>
        </Section>

        <Section icon={KeyRound} title="Akun Admin" desc="Ganti username / password Seller Centre">
          <form onSubmit={changePassword} className="space-y-3">
            {passMsg && (
              <p className={`rounded-lg px-3 py-2 text-xs font-semibold ${passMsg.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
                {passMsg.text}
              </p>
            )}
            <Field label="Password saat ini">
              <input type="password" required autoComplete="current-password" value={curPass} onChange={(e) => setCurPass(e.target.value)} className="ks-input text-xs" />
            </Field>
            <Field label="Username">
              <input required autoComplete="username" value={newUser} onChange={(e) => setNewUser(e.target.value)} className="ks-input text-xs" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Password baru">
                <input type="password" autoComplete="new-password" value={newPass} onChange={(e) => setNewPass(e.target.value)} placeholder="Kosongkan jika tetap" className="ks-input text-xs" />
              </Field>
              <Field label="Ulangi password baru">
                <input type="password" autoComplete="new-password" value={newPass2} onChange={(e) => setNewPass2(e.target.value)} className="ks-input text-xs" />
              </Field>
            </div>
            <button type="submit" className="btn-primary w-full py-2 text-xs">
              Perbarui Akun
            </button>
          </form>
        </Section>

        <Section icon={Database} title="Data & Backup" desc="Produk, pesanan & pengaturan tersimpan di database server. Unduh backup rutin agar aman.">
          <div className="space-y-2">
            {legacy && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <div className="font-bold">Ada data dari versi lama di browser ini</div>
                <p className="mt-0.5 text-[11px]">
                  {legacy.products.length} produk, {legacy.orders.length} pesanan, {legacy.vouchers.length} voucher. Pindahkan ke server agar
                  tidak hilang.
                </p>
                <div className="mt-2 flex gap-2">
                  <button type="button" onClick={importLegacy} className="btn-primary px-3 py-1.5 text-[11px]">
                    Pindahkan ke server
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      store.clearLegacyData();
                      setLegacy(null);
                    }}
                    className="rounded-lg px-3 py-1.5 text-[11px] font-semibold hover:bg-amber-100 cursor-pointer"
                  >
                    Abaikan
                  </button>
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={exportBackup}
              className="flex w-full items-center gap-2 rounded-xl border border-zinc-200 px-3.5 py-2.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
            >
              <Download className="h-4 w-4" /> Unduh backup (.json)
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex w-full items-center gap-2 rounded-xl border border-zinc-200 px-3.5 py-2.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
            >
              <Upload className="h-4 w-4" /> Pulihkan dari file backup
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && importBackup(e.target.files[0])}
            />
            <button
              type="button"
              onClick={async () => {
                if (
                  await confirm({
                    title: 'Reset ke data awal?',
                    message: 'Semua produk, pesanan dan voucher diganti data contoh. Unduh backup dulu jika perlu. Pengaturan toko tidak berubah.',
                    confirmLabel: 'Reset data',
                    danger: true,
                  })
                )
                  store.resetAll();
              }}
              className="flex w-full items-center gap-2 rounded-xl border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" /> Reset produk, pesanan & voucher
            </button>
          </div>
        </Section>

        <StoragePanel store={store} />

        <JubelioPanel store={store} />
      </div>

      {dirty && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white/95 backdrop-blur lg:left-60 fade-up">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <span className="text-xs font-semibold text-zinc-600">Ada perubahan yang belum disimpan.</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setS(store.settings)}
                className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                Batalkan
              </button>
              <button type="button" onClick={save} className="btn-primary py-2 text-xs">
                <Save className="h-4 w-4" /> Simpan Pengaturan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
