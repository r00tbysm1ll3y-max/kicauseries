/**
 * Video produk: dikompres di browser lalu diunggah ke penyimpanan toko.
 *
 * Kompres memakai WebCodecs (lewat library mediabunny, hanya dimuat saat admin mengunggah video):
 * - sisi terpanjang maks. 1280 px (HD 720p — tajam di HP & laptop), tidak pernah diperbesar
 * - H.264 + AAC dalam MP4 (bisa diputar di semua HP & browser), kualitas "tinggi"
 * - bila hasil kompres tidak lebih kecil dari aslinya (video sudah efisien), file asli yang dipakai
 * Upload:
 * - Vercel Blob → langsung dari browser ke Blob (tidak lewat server, jadi tidak kena batas 4,5 MB)
 * - penyimpanan lokal (development / VPS) → dikirim ke server
 */
import { api } from './api';

export const MAX_VIDEO_SECONDS = 180;
const MAX_SIDE = 1280;

export interface VideoProgress {
  stage: 'kompres' | 'unggah';
  /** 0..1 */
  progress: number;
}

export interface UploadedVideo {
  url: string;
  originalBytes: number;
  bytes: number;
  compressed: boolean;
}

const randomName = () => `vid-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** Kompres video. Mengembalikan file asli bila browser tidak mendukung atau hasilnya tidak lebih kecil. */
const compressVideo = async (file: File, onProgress: (p: number) => void): Promise<{ blob: Blob; ext: 'mp4' | 'webm'; compressed: boolean }> => {
  const originalExt: 'mp4' | 'webm' = file.type === 'video/webm' ? 'webm' : 'mp4';
  const {
    Input,
    Output,
    Conversion,
    BlobSource,
    BufferTarget,
    Mp4OutputFormat,
    ALL_FORMATS,
    QUALITY_HIGH,
    QUALITY_MEDIUM,
    canEncodeVideo,
  } = await import('mediabunny');

  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const duration = await input.computeDuration().catch(() => 0);
  if (duration > MAX_VIDEO_SECONDS + 1)
    throw new Error(`Video maksimal ${Math.round(MAX_VIDEO_SECONDS / 60)} menit. Potong dulu videonya, lalu unggah lagi.`);

  const track = await input.getPrimaryVideoTrack();
  if (!track) throw new Error('File ini tidak berisi video.');
  if (!(await canEncodeVideo('avc').catch(() => false))) {
    // Browser lama tanpa WebCodecs → unggah apa adanya (hanya bila formatnya bisa diputar di web)
    if (!/^video\/(mp4|webm)$/.test(file.type)) throw new Error('Browser ini tidak bisa mengubah format video. Gunakan Chrome terbaru, atau unggah video MP4.');
    return { blob: file, ext: originalExt, compressed: false };
  }

  const w = track.displayWidth;
  const h = track.displayHeight;
  const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
  const size = scale < 1 ? (w >= h ? { width: Math.round((w * scale) / 2) * 2 } : { height: Math.round((h * scale) / 2) * 2 }) : {};

  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const conversion = await Conversion.init({
    input,
    output,
    video: { ...size, codec: 'avc', quality: QUALITY_HIGH },
    audio: { codec: 'aac', quality: QUALITY_MEDIUM },
  });
  if (!conversion.isValid) {
    if (/^video\/(mp4|webm)$/.test(file.type)) return { blob: file, ext: originalExt, compressed: false };
    throw new Error('Format video ini tidak didukung. Gunakan video MP4.');
  }
  conversion.onProgress = (p) => onProgress(p);
  await conversion.execute();
  const buffer = output.target.buffer;
  if (!buffer) throw new Error('Gagal mengompres video.');
  const blob = new Blob([buffer], { type: 'video/mp4' });

  // Hasil kompres tidak lebih kecil dan aslinya sudah format web → pakai asli
  if (blob.size >= file.size && /^video\/(mp4|webm)$/.test(file.type)) return { blob: file, ext: originalExt, compressed: false };
  return { blob, ext: 'mp4', compressed: true };
};

/** Kompres + unggah video produk. Mengembalikan URL video. */
export const uploadProductVideo = async (file: File, onProgress: (p: VideoProgress) => void): Promise<UploadedVideo> => {
  if (!file.type.startsWith('video/')) throw new Error('Pilih file video (MP4, MOV, atau WEBM).');
  const info = await api.admin.videoInfo();

  onProgress({ stage: 'kompres', progress: 0 });
  const { blob, ext, compressed } = await compressVideo(file, (p) => onProgress({ stage: 'kompres', progress: p }));
  if (blob.size > info.maxBytes)
    throw new Error(`Video masih terlalu besar (${Math.round(blob.size / 1024 / 1024)} MB, maks. ${Math.round(info.maxBytes / 1024 / 1024)} MB). Potong videonya agar lebih pendek.`);

  const name = `${randomName()}.${ext}`;
  const contentType = ext === 'webm' ? 'video/webm' : 'video/mp4';
  onProgress({ stage: 'unggah', progress: 0 });

  let url: string;
  if (info.mode === 'blob') {
    const { uploadPresigned } = await import('@vercel/blob/client');
    await uploadPresigned(`produk/${name}`, blob, {
      access: info.access,
      contentType,
      handleUploadUrl: '/api/admin/upload/video/presign',
      multipart: blob.size > 20 * 1024 * 1024,
      onUploadProgress: (e) => onProgress({ stage: 'unggah', progress: e.percentage / 100 }),
    });
    url = (await api.admin.videoDone(name)).url;
  } else {
    url = (await api.admin.videoDirect(name, blob, (p) => onProgress({ stage: 'unggah', progress: p }))).url;
  }
  onProgress({ stage: 'unggah', progress: 1 });
  return { url, originalBytes: file.size, bytes: blob.size, compressed };
};
