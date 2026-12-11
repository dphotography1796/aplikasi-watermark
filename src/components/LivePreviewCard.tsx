import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Eye, Loader2 } from 'lucide-react';
import type { BatchFileItem, WatermarkSettings } from '../types/watermark';
import {
  drawWatermarkOnContext,
  formatBytes,
  loadImageElement,
  processFullResolutionPhoto,
} from '../utils/watermarkEngine';
import sampleStudioPhoto from '../assets/images/sample_event_photo_1797000065731.jpg';

interface LivePreviewCardProps {
  items: BatchFileItem[];
  settings: WatermarkSettings;
  logoElement: HTMLImageElement | null;
}

export const LivePreviewCard: React.FC<LivePreviewCardProps> = ({
  items,
  settings,
  logoElement,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [previewIndex, setPreviewIndex] = useState(0);
  const [sourceDimensions, setSourceDimensions] = useState<{ w: number; h: number } | null>(null);
  const [isExportingSample, setIsExportingSample] = useState(false);

  const safeIndex = items.length > 0 ? Math.min(previewIndex, items.length - 1) : 0;
  const activeItem = items.length > 0 ? items[safeIndex] : null;

  useEffect(() => {
    setPreviewIndex(0);
  }, [items.length === 0]);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    let sourceImg: HTMLImageElement | null = null;

    const renderPreview = async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      try {
        const src = activeItem ? (objectUrl = URL.createObjectURL(activeItem.file)) : sampleStudioPhoto;
        sourceImg = await loadImageElement(src);
        if (cancelled) return;

        const natW = sourceImg.naturalWidth || sourceImg.width;
        const natH = sourceImg.naturalHeight || sourceImg.height;
        setSourceDimensions({ w: natW, h: natH });

        // Render preview secara efisien (max lebar 1280px untuk responsivitas slider 60fps),
        // sedangkan proses batch upload selalu menggunakan naturalWidth x naturalHeight asli.
        const maxPreviewW = 1280;
        const scale = natW > maxPreviewW ? maxPreviewW / natW : 1;
        const viewW = Math.max(1, Math.round(natW * scale));
        const viewH = Math.max(1, Math.round(natH * scale));

        canvas.width = viewW;
        canvas.height = viewH;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.clearRect(0, 0, viewW, viewH);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(sourceImg, 0, 0, viewW, viewH);

        drawWatermarkOnContext(ctx, viewW, viewH, settings, logoElement);
      } catch {
        // Ignore transient decode error on preview change
      } finally {
        if (objectUrl) {
          URL.revokeObjectURL(objectUrl);
          objectUrl = null;
        }
        if (sourceImg) {
          sourceImg.src = '';
          sourceImg = null;
        }
      }
    };

    renderPreview();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [activeItem, settings, logoElement]);

  const handleDownloadFullResSample = async () => {
    setIsExportingSample(true);
    try {
      let targetFile: File;
      if (activeItem) {
        targetFile = activeItem.file;
      } else {
        const resp = await fetch(sampleStudioPhoto);
        const blob = await resp.blob();
        targetFile = new File([blob], 'sample_studio_photo.jpg', { type: 'image/jpeg' });
      }

      const result = await processFullResolutionPhoto(targetFile, settings, logoElement);
      const url = URL.createObjectURL(result.blob);
      const a = document.createElement('a');
      a.href = url;
      const baseName = targetFile.name.replace(/\.[^.]+$/, '');
      const ext =
        result.outputMimeType === 'image/png'
          ? 'png'
          : result.outputMimeType === 'image/webp'
            ? 'webp'
            : 'jpg';
      a.download = `${baseName}_watermarked.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setIsExportingSample(false);
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Eye className="w-4 h-4 text-slate-500 shrink-0" />
          <h2 className="text-base font-semibold text-slate-900 whitespace-nowrap">Live Preview</h2>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span className="text-xs text-slate-500 truncate">
            {activeItem
              ? `${activeItem.name} (${formatBytes(activeItem.originalSize)})`
              : 'Foto Sampel Studio (unggah foto untuk pratinjau batch Anda)'}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {sourceDimensions && (
            <span className="text-xs font-mono text-slate-600 tabular-nums whitespace-nowrap">
              {sourceDimensions.w} × {sourceDimensions.h} px
            </span>
          )}

          {items.length > 1 && (
            <div className="inline-flex items-center border border-slate-200 rounded-lg bg-slate-50">
              <button
                type="button"
                onClick={() => setPreviewIndex((i) => Math.max(0, i - 1))}
                disabled={safeIndex === 0}
                aria-label="Foto sebelumnya"
                className="p-1.5 text-slate-600 hover:text-slate-900 disabled:opacity-35 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2 text-xs font-mono text-slate-700 tabular-nums">
                {safeIndex + 1}/{items.length}
              </span>
              <button
                type="button"
                onClick={() => setPreviewIndex((i) => Math.min(items.length - 1, i + 1))}
                disabled={safeIndex >= items.length - 1}
                aria-label="Foto berikutnya"
                className="p-1.5 text-slate-600 hover:text-slate-900 disabled:opacity-35 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleDownloadFullResSample}
            disabled={isExportingSample}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            {isExportingSample ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>Unduh Uji 100%</span>
          </button>
        </div>
      </div>

      <div className="bg-slate-950 p-4 flex items-center justify-center min-h-[300px] max-h-[460px]">
        <canvas
          ref={canvasRef}
          className="max-w-full max-h-[420px] w-auto h-auto rounded-md shadow-sm object-contain"
        />
      </div>
    </section>
  );
};
