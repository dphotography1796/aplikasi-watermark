import type { WatermarkSettings } from '../types/watermark';
import { WATERMARK_STORAGE_KEY } from '../config/driveConfig';

export const DEFAULT_WATERMARK_SETTINGS: WatermarkSettings = {
  mode: 'logo-text',
  text: '© Studio Dokumentasi',
  position: 'bottom-right',
  sizePercent: 18,
  opacityPercent: 82,
  textColor: 'light',
  removeWhiteBg: true,
  whiteBgTolerance: 34,
  logoRawDataUrl: null,
  logoProcessedDataUrl: null,
  logoFileName: null,
};

export function loadWatermarkSettings(): WatermarkSettings {
  try {
    const raw = localStorage.getItem(WATERMARK_STORAGE_KEY);
    if (!raw) return DEFAULT_WATERMARK_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<WatermarkSettings>;
    return {
      ...DEFAULT_WATERMARK_SETTINGS,
      ...parsed,
    };
  } catch {
    return DEFAULT_WATERMARK_SETTINGS;
  }
}

export function saveWatermarkSettings(settings: WatermarkSettings): { saved: boolean; error?: string } {
  try {
    localStorage.setItem(WATERMARK_STORAGE_KEY, JSON.stringify(settings));
    return { saved: true };
  } catch (err) {
    return {
      saved: false,
      error:
        err instanceof Error
          ? 'Ukuran logo terlalu besar untuk penyimpanan lokal browser.'
          : 'Gagal menyimpan pengaturan watermark ke localStorage.',
    };
  }
}

export function resolveOutputMimeType(file: File): string {
  const type = (file.type || '').toLowerCase();
  const name = file.name.toLowerCase();

  if (type === 'image/png' || name.endsWith('.png')) {
    return 'image/png';
  }
  if (type === 'image/webp' || name.endsWith('.webp')) {
    return 'image/webp';
  }
  return 'image/jpeg';
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar ke Canvas.'));
    img.src = src;
  });
}

/**
 * Membaca file logo dan memastikan ukuran aset logo tetap aman untuk localStorage
 * sambil mempertahankan transparansi PNG. (Tidak memengaruhi foto batch asli).
 */
export async function readLogoFileAsDataUrl(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const maxDim = 1200;
    let targetW = img.naturalWidth || img.width || 400;
    let targetH = img.naturalHeight || img.height || 400;

    if (targetW > maxDim || targetH > maxDim) {
      const ratio = Math.min(maxDim / targetW, maxDim / targetH);
      targetW = Math.max(1, Math.round(targetW * ratio));
      targetH = Math.max(1, Math.round(targetH * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D tidak tersedia.');

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const dataUrl = canvas.toDataURL('image/png');
    ctx.clearRect(0, 0, targetW, targetH);
    canvas.width = 0;
    canvas.height = 0;
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Menghapus latar belakang putih/terang pada logo menggunakan pemrosesan piksel HTML5 Canvas
 * dengan toleransi yang dapat diatur serta feathering halus di tepi logo.
 */
export async function processLogoWhiteBackground(
  rawDataUrl: string,
  tolerance: number
): Promise<string> {
  const img = await loadImageElement(rawDataUrl);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D tidak tersedia untuk memproses logo.');

  ctx.drawImage(img, 0, 0, w, h);
  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;

  // Map tolerance (8..85) ke jarak Euclidean dari putih murni (255,255,255)
  const hardThreshold = tolerance * 1.85;
  const featherRange = 28;
  const softThreshold = hardThreshold + featherRange;

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a === 0) continue;

    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    const dr = 255 - r;
    const dg = 255 - g;
    const db = 255 - b;
    const dist = Math.sqrt(dr * dr + dg * dg + db * db);

    // Pastikan piksel tergolong netral/terang agar warna pastel cerah tidak terhapus berlebihan
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const chroma = maxC - minC;

    if (dist <= hardThreshold && chroma <= hardThreshold * 0.75) {
      data[i + 3] = 0;
    } else if (dist <= softThreshold && chroma <= softThreshold * 0.85) {
      const factor = (dist - hardThreshold) / featherRange;
      data[i + 3] = Math.round(a * Math.max(0, Math.min(1, factor)));
    }
  }

  ctx.putImageData(imageData, 0, 0);
  const outputUrl = canvas.toDataURL('image/png');
  ctx.clearRect(0, 0, w, h);
  canvas.width = 0;
  canvas.height = 0;
  return outputUrl;
}

interface WatermarkStampGeometry {
  totalWidth: number;
  totalHeight: number;
  logoWidth: number;
  logoHeight: number;
  fontSize: number;
  textWidth: number;
  gap: number;
  hasLogo: boolean;
  hasText: boolean;
}

function computeWatermarkGeometry(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  settings: WatermarkSettings,
  logoImg: HTMLImageElement | null
): WatermarkStampGeometry {
  const showLogo = (settings.mode === 'logo-text' || settings.mode === 'logo-only') && Boolean(logoImg);
  const cleanText = settings.text.trim();
  const showText =
    (settings.mode === 'logo-text' || settings.mode === 'text-only') && cleanText.length > 0;

  // Ukuran dasar proporsional terhadap lebar foto (% lebar foto)
  const targetSpan = Math.max(24, canvasWidth * (settings.sizePercent / 100));

  let logoWidth = 0;
  let logoHeight = 0;

  if (showLogo && logoImg) {
    const lw = logoImg.naturalWidth || logoImg.width || 100;
    const lh = logoImg.naturalHeight || logoImg.height || 100;
    const aspect = lw / lh;

    if (showText) {
      // Saat Logo + Teks berdampingan, logo memakai proporsi seimbang dari span target
      logoWidth = targetSpan * 0.42;
      logoHeight = logoWidth / aspect;
      const maxLogoH = canvasHeight * 0.22;
      if (logoHeight > maxLogoH) {
        logoHeight = maxLogoH;
        logoWidth = logoHeight * aspect;
      }
    } else {
      logoWidth = targetSpan;
      logoHeight = logoWidth / aspect;
      const maxLogoH = canvasHeight * 0.45;
      if (logoHeight > maxLogoH) {
        logoHeight = maxLogoH;
        logoWidth = logoHeight * aspect;
      }
    }
  }

  const fontSize = showText
    ? Math.max(12, Math.round(showLogo ? Math.max(logoHeight * 0.46, targetSpan * 0.13) : targetSpan * 0.17))
    : 0;

  let textWidth = 0;
  if (showText) {
    ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif`;
    textWidth = ctx.measureText(cleanText).width;
  }

  const gap = showLogo && showText ? Math.max(8, Math.round(fontSize * 0.55)) : 0;
  const totalWidth = showLogo && showText ? logoWidth + gap + textWidth : showLogo ? logoWidth : textWidth;
  const totalHeight = Math.max(logoHeight, showText ? fontSize * 1.25 : 0);

  return {
    totalWidth,
    totalHeight,
    logoWidth,
    logoHeight,
    fontSize,
    textWidth,
    gap,
    hasLogo: showLogo,
    hasText: showText,
  };
}

function drawSingleWatermarkStamp(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  geom: WatermarkStampGeometry,
  settings: WatermarkSettings,
  logoImg: HTMLImageElement | null
): void {
  const cleanText = settings.text.trim();
  const centerY = y + geom.totalHeight / 2;

  if (geom.hasLogo && logoImg) {
    const logoY = centerY - geom.logoHeight / 2;
    ctx.drawImage(logoImg, x, logoY, geom.logoWidth, geom.logoHeight);
  }

  if (geom.hasText && cleanText) {
    const textX = geom.hasLogo ? x + geom.logoWidth + geom.gap : x;
    ctx.font = `600 ${geom.fontSize}px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';

    const isLight = settings.textColor === 'light';
    ctx.shadowColor = isLight ? 'rgba(15, 23, 42, 0.58)' : 'rgba(255, 255, 255, 0.65)';
    ctx.shadowBlur = Math.max(4, Math.round(geom.fontSize * 0.24));
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.max(1, Math.round(geom.fontSize * 0.06));
    ctx.fillStyle = isLight ? '#FFFFFF' : '#0F172A';

    ctx.fillText(cleanText, textX, centerY);

    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
  }
}

/**
 * Menggambar watermark pada Canvas 2D dengan logika identik antara Live Preview dan Export Full-Res.
 */
export function drawWatermarkOnContext(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  settings: WatermarkSettings,
  logoImg: HTMLImageElement | null
): void {
  const geom = computeWatermarkGeometry(ctx, canvasWidth, canvasHeight, settings, logoImg);
  if ((!geom.hasLogo && !geom.hasText) || geom.totalWidth <= 0 || geom.totalHeight <= 0) {
    return;
  }

  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(1, settings.opacityPercent / 100));
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const margin = Math.max(16, Math.round(Math.min(canvasWidth, canvasHeight) * 0.032));

  if (settings.position === 'bottom-right') {
    const x = Math.max(margin, canvasWidth - margin - geom.totalWidth);
    const y = Math.max(margin, canvasHeight - margin - geom.totalHeight);
    drawSingleWatermarkStamp(ctx, x, y, geom, settings, logoImg);
  } else if (settings.position === 'bottom-left') {
    const x = margin;
    const y = Math.max(margin, canvasHeight - margin - geom.totalHeight);
    drawSingleWatermarkStamp(ctx, x, y, geom, settings, logoImg);
  } else if (settings.position === 'center') {
    const x = (canvasWidth - geom.totalWidth) / 2;
    const y = (canvasHeight - geom.totalHeight) / 2;
    drawSingleWatermarkStamp(ctx, x, y, geom, settings, logoImg);
  } else if (settings.position === 'tiled') {
    const angle = (-28 * Math.PI) / 180;
    const stepX = Math.max(geom.totalWidth * 1.65, canvasWidth * 0.28);
    const stepY = Math.max(geom.totalHeight * 3.0, canvasHeight * 0.22);

    ctx.translate(canvasWidth / 2, canvasHeight / 2);
    ctx.rotate(angle);

    const diagonal = Math.sqrt(canvasWidth * canvasWidth + canvasHeight * canvasHeight);
    const halfSpan = diagonal * 0.72;

    let rowIndex = 0;
    for (let y = -halfSpan; y <= halfSpan; y += stepY) {
      const xOffset = (rowIndex % 2) * (stepX * 0.5);
      for (let x = -halfSpan - xOffset; x <= halfSpan; x += stepX) {
        drawSingleWatermarkStamp(
          ctx,
          x - geom.totalWidth / 2,
          y - geom.totalHeight / 2,
          geom,
          settings,
          logoImg
        );
      }
      rowIndex++;
    }
  }

  ctx.restore();
}

export interface ProcessedPhotoResult {
  blob: Blob;
  width: number;
  height: number;
  outputMimeType: string;
}

/**
 * Memproses satu file foto pada resolusi asli penuh (naturalWidth x naturalHeight)
 * tanpa downscaling & tanpa kompresi (kualitas 1.0, format asli dipertahankan),
 * serta membersihkan referensi memori segera setelah ekspor Blob selesai.
 */
export async function processFullResolutionPhoto(
  file: File,
  settings: WatermarkSettings,
  logoImg: HTMLImageElement | null
): Promise<ProcessedPhotoResult> {
  const objectUrl = URL.createObjectURL(file);
  const canvas = document.createElement('canvas');
  let img: HTMLImageElement | null = null;

  try {
    img = await loadImageElement(objectUrl);
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;

    if (!width || !height) {
      throw new Error('Dimensi gambar tidak valid atau korup.');
    }

    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) {
      throw new Error('Gagal menginisialisasi konteks HTML5 Canvas.');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);

    // Segera lepaskan objectURL dan referensi elemen gambar sumber
    URL.revokeObjectURL(objectUrl);
    img.src = '';
    img = null;

    drawWatermarkOnContext(ctx, width, height, settings, logoImg);

    const outputMimeType = resolveOutputMimeType(file);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) {
            resolve(result);
          } else {
            reject(new Error('Gagal mengekspor gambar hasil watermark ke Blob.'));
          }
        },
        outputMimeType,
        1.0
      );
    });

    ctx.clearRect(0, 0, width, height);
    return {
      blob,
      width,
      height,
      outputMimeType,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
    if (img) {
      img.src = '';
      img = null;
    }
    canvas.width = 0;
    canvas.height = 0;
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / Math.pow(1024, i);
  return `${value.toFixed(i === 0 ? 0 : 2)} ${units[i]}`;
}
