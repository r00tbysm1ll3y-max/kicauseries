import React, { useEffect, useRef, useState } from 'react';
import { Film, ImagePlus, Link2, Loader2, Star, Trash2, X } from 'lucide-react';
import { api } from '../../lib/api';
import { compressImageFile, formatBytes } from '../../lib/image';
import { MAX_EXTRA_IMAGES } from '../../lib/product';
import { MAX_VIDEO_SECONDS, uploadProductVideo, type VideoProgress } from '../../lib/video';

const MAX_PHOTOS = MAX_EXTRA_IMAGES + 1;

interface Props {
  /** Foto produk berurutan; foto pertama = foto utama */
  images: string[];
  onImagesChange: (images: string[]) => void;
  videoUrl: string;
  onVideoChange: (url: string) => void;
  /** true selama foto/video sedang diproses (tombol Simpan dikunci) */
  onBusyChange: (busy: boolean) => void;
  /** Dipanggil untuk tiap file yang baru diunggah (agar bisa dihapus lagi bila form dibatalkan) */
  onUploaded: (url: string) => void;
}

const Label: React.FC<{ children: React.ReactNode; hint?: string }> = ({ children, hint }) => (
  <span className="text-xs font-bold text-zinc-700">
    {children}
    {hint && <span className="ml-1 font-normal text-zinc-400">{hint}</span>}
  </span>
);

/** Foto & video produk: unggah, kompres otomatis, atur foto utama, hapus */
export const ProductMediaEditor: React.FC<Props> = ({ images, onImagesChange, videoUrl, onVideoChange, onBusyChange, onUploaded }) => {
  const photoRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);
  const [photoBusy, setPhotoBusy] = useState(0);
  const [videoProgress, setVideoProgress] = useState<VideoProgress | null>(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [linkInput, setLinkInput] = useState<string | null>(null);
  // Salinan terbaru daftar foto (beberapa foto diunggah bergantian)
  const latest = useRef(images);
  useEffect(() => {
    latest.current = images;
  }, [images]);

  const busy = photoBusy > 0 || videoProgress !== null;
  useEffect(() => onBusyChange(busy), [busy, onBusyChange]);

  const addPhotos = async (fileList: FileList | File[] | null | undefined) => {
    const all = Array.from(fileList ?? []).filter((f) => f.type.startsWith('image/'));
    if (!all.length) return;
    const room = MAX_PHOTOS - latest.current.length;
    if (room <= 0) {
      setError(`Maksimal ${MAX_PHOTOS} foto per produk.`);
      return;
    }
    const files = all.slice(0, room);
    setError(all.length > room ? `Hanya ${room} foto pertama yang ditambahkan (maks. ${MAX_PHOTOS} foto).` : '');
    setNote('');
    setPhotoBusy((n) => n + files.length);
    let before = 0;
    let after = 0;
    for (const file of files) {
      try {
        const img = await compressImageFile(file);
        const { url } = await api.admin.upload(img.dataUrl);
        onUploaded(url);
        before += img.originalBytes;
        after += img.bytes;
        onImagesChange([...latest.current, url]);
        latest.current = [...latest.current, url];
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Gagal mengunggah foto.');
      } finally {
        setPhotoBusy((n) => n - 1);
      }
    }
    if (after > 0) setNote(`Foto dikompres otomatis: ${formatBytes(before)} → ${formatBytes(after)}`);
    if (photoRef.current) photoRef.current.value = '';
  };

  const addVideo = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    setNote('');
    setVideoProgress({ stage: 'kompres', progress: 0 });
    try {
      const v = await uploadProductVideo(file, setVideoProgress);
      onUploaded(v.url);
      onVideoChange(v.url);
      setNote(
        v.compressed
          ? `Video dikompres otomatis: ${formatBytes(v.originalBytes)} → ${formatBytes(v.bytes)}`
          : `Video diunggah (${formatBytes(v.bytes)}) — sudah efisien, tidak perlu dikompres.`
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal mengunggah video.');
    } finally {
      setVideoProgress(null);
      if (videoRef.current) videoRef.current.value = '';
    }
  };

  const remove = (i: number) => onImagesChange(images.filter((_, n) => n !== i));
  const makeMain = (i: number) => onImagesChange([images[i], ...images.filter((_, n) => n !== i)]);

  const main = images[0];

  return (
    <div className="space-y-3">
      {/* Foto utama */}
      <div className="space-y-1.5">
        <Label hint={`(${images.length}/${MAX_PHOTOS} — foto pertama jadi foto utama)`}>Foto Produk</Label>
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void addPhotos(e.dataTransfer.files);
          }}
          className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-zinc-300 bg-zinc-50"
        >
          {main ? (
            <img src={main} alt="Foto utama produk" className="h-full w-full object-cover" />
          ) : (
            <button
              type="button"
              onClick={() => photoRef.current?.click()}
              className="flex h-full w-full flex-col items-center justify-center gap-2 text-zinc-500 hover:bg-zinc-100 cursor-pointer"
            >
              <ImagePlus className="h-9 w-9 text-zinc-400" />
              <span className="text-xs font-bold">Pilih / seret foto ke sini</span>
              <span className="text-[10px] text-zinc-400">JPG, PNG, WEBP · bisa pilih beberapa sekaligus</span>
            </button>
          )}
          {photoBusy > 0 && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-white/80 text-[11px] font-semibold text-zinc-600">
              <Loader2 className="h-7 w-7 animate-spin text-[#DC2626]" />
              Mengompres & mengunggah {photoBusy} foto…
            </div>
          )}
        </div>
      </div>

      {/* Semua foto */}
      {(images.length > 0 || photoBusy > 0) && (
        <div className="grid grid-cols-4 gap-1.5">
          {images.map((url, i) => (
            <div key={url} className={`group relative aspect-square overflow-hidden rounded-lg border-2 ${i === 0 ? 'border-[#DC2626]' : 'border-zinc-200'}`}>
              <img src={url} alt={`Foto ${i + 1}`} className="h-full w-full object-cover" />
              {i === 0 ? (
                <span className="absolute left-0.5 top-0.5 rounded bg-[#DC2626] px-1 text-[8px] font-bold text-white">UTAMA</span>
              ) : (
                <button
                  type="button"
                  title="Jadikan foto utama"
                  aria-label={`Jadikan foto ${i + 1} foto utama`}
                  onClick={() => makeMain(i)}
                  className="absolute left-0.5 top-0.5 rounded bg-white/90 p-0.5 text-zinc-600 shadow hover:text-[#DC2626] cursor-pointer"
                >
                  <Star className="h-3 w-3" />
                </button>
              )}
              <button
                type="button"
                title="Hapus foto"
                aria-label={`Hapus foto ${i + 1}`}
                onClick={() => remove(i)}
                className="absolute right-0.5 top-0.5 rounded bg-white/90 p-0.5 text-red-600 shadow hover:bg-white cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
          {images.length < MAX_PHOTOS && (
            <button
              type="button"
              onClick={() => photoRef.current?.click()}
              className="flex aspect-square flex-col items-center justify-center rounded-lg border-2 border-dashed border-zinc-300 text-zinc-400 hover:border-[#DC2626] hover:text-[#DC2626] cursor-pointer"
              aria-label="Tambah foto"
            >
              <ImagePlus className="h-5 w-5" />
              <span className="text-[9px] font-bold">Tambah</span>
            </button>
          )}
        </div>
      )}
      <input
        ref={photoRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        aria-label="Upload foto produk"
        onChange={(e) => void addPhotos(e.target.files)}
      />

      {linkInput !== null ? (
        <div className="flex gap-1.5">
          <input
            value={linkInput}
            onChange={(e) => setLinkInput(e.target.value)}
            placeholder="https://… atau /products/…"
            aria-label="Link foto"
            className="ks-input py-1.5 text-xs"
          />
          <button
            type="button"
            disabled={!linkInput.trim() || images.length >= MAX_PHOTOS}
            onClick={() => {
              onImagesChange([...images, linkInput.trim()]);
              setLinkInput(null);
            }}
            className="shrink-0 rounded-lg bg-zinc-800 px-2.5 text-[11px] font-bold text-white disabled:opacity-40 cursor-pointer"
          >
            Tambah
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setLinkInput('')}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-500 hover:text-[#DC2626] cursor-pointer"
        >
          <Link2 className="h-3 w-3" /> atau tempel link foto
        </button>
      )}

      {/* Video */}
      <div className="space-y-1.5 border-t border-zinc-100 pt-3">
        <Label hint={`(opsional, maks. ${MAX_VIDEO_SECONDS / 60} menit)`}>Video Produk</Label>
        {videoProgress ? (
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3">
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-zinc-600">
              <span className="inline-flex items-center gap-1.5">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#DC2626]" />
                {videoProgress.stage === 'kompres' ? 'Mengompres video…' : 'Mengunggah video…'}
              </span>
              <span>{Math.round(videoProgress.progress * 100)}%</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-zinc-200">
              <div className="h-full rounded-full bg-[#DC2626] transition-[width]" style={{ width: `${Math.round(videoProgress.progress * 100)}%` }} />
            </div>
            <p className="mt-1.5 text-[10px] text-zinc-400">Jangan tutup halaman ini sampai selesai.</p>
          </div>
        ) : videoUrl ? (
          <div className="space-y-1.5">
            <video src={videoUrl} controls preload="metadata" playsInline className="aspect-video w-full rounded-xl bg-black" />
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => videoRef.current?.click()}
                className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[11px] font-bold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                Ganti video
              </button>
              <button
                type="button"
                onClick={() => onVideoChange('')}
                className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-[11px] font-bold text-red-600 hover:bg-red-50 cursor-pointer"
              >
                <Trash2 className="h-3 w-3" /> Hapus video
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => videoRef.current?.click()}
            className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-zinc-300 py-3 text-xs font-bold text-zinc-500 hover:border-[#DC2626] hover:text-[#DC2626] cursor-pointer"
          >
            <Film className="h-4 w-4" /> Tambah video
          </button>
        )}
        <input
          ref={videoRef}
          type="file"
          accept="video/mp4,video/quicktime,video/webm,video/*"
          className="hidden"
          aria-label="Upload video produk"
          onChange={(e) => void addVideo(e.target.files?.[0])}
        />
      </div>

      {note && <p className="text-[11px] font-semibold text-emerald-700">{note}</p>}
      {error && <p className="text-[11px] font-semibold text-red-600">{error}</p>}
    </div>
  );
};
