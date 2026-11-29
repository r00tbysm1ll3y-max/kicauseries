/**
 * Kompres foto di browser sebelum diunggah, supaya penyimpanan hemat tanpa terlihat menurun kualitasnya:
 * - sisi terpanjang maks. 1600 px (cukup tajam untuk layar HP & zoom di laptop; tidak pernah diperbesar)
 * - disimpan sebagai WebP kualitas 82% (bila browser mendukung), atau JPEG 85%
 * - bila foto asli ternyata sudah lebih kecil & ukurannya sudah pas, foto asli yang dipakai (tidak dikompres ulang)
 */
export interface CompressedImage {
  dataUrl: string;
  /** Ukuran sebelum & sesudah (byte) */
  originalBytes: number;
  bytes: number;
  width: number;
  height: number;
}

const MAX_SIDE = 1600;

const readAsDataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('Foto tidak bisa dibaca.'));
    r.readAsDataURL(blob);
  });

const canvasToBlob = (canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> =>
  new Promise((resolve) => canvas.toBlob(resolve, type, quality));

const loadImage = (file: File): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Foto tidak bisa dibaca. Gunakan JPG, PNG, atau WEBP.'));
    };
    img.src = url;
  });

export const compressImageFile = async (file: File, maxSide = MAX_SIDE): Promise<CompressedImage> => {
  // HEIC dari iPhone biasanya sudah otomatis jadi JPEG saat dipilih lewat browser
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Format foto harus JPG, PNG, atau WEBP.');
  const img = await loadImage(file);
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Browser tidak mendukung pengolahan foto.');
  ctx.fillStyle = '#ffffff'; // latar putih untuk PNG transparan
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);

  let out = await canvasToBlob(canvas, 'image/webp', 0.82);
  if (!out || out.type !== 'image/webp') out = await canvasToBlob(canvas, 'image/jpeg', 0.85); // browser lama
  if (!out) throw new Error('Gagal mengompres foto.');

  // Foto asli sudah kecil & tidak perlu diperkecil → pakai asli (hindari kompres ulang yang tidak perlu)
  const keepOriginal = scale === 1 && file.type !== 'image/png' && file.size <= out.size;
  const chosen = keepOriginal ? file : out;
  return { dataUrl: await readAsDataUrl(chosen), originalBytes: file.size, bytes: chosen.size, width, height };
};

/** Tetap ada untuk kode lama: kompres & kembalikan data URL saja */
export const resizeImageFile = async (file: File): Promise<string> => (await compressImageFile(file)).dataUrl;

export const formatBytes = (n: number): string =>
  n <= 0
    ? '0 KB'
    : n >= 1024 * 1024 * 1024
      ? `${(n / 1024 / 1024 / 1024).toFixed(2).replace('.', ',')} GB`
      : n >= 1024 * 1024
        ? `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} MB`
        : `${Math.max(1, Math.round(n / 1024))} KB`;
