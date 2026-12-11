import React, { useRef, useState } from 'react';
import { Upload, Trash2, Image as ImageIcon, Type, Layers, AlertCircle } from 'lucide-react';
import type {
  WatermarkMode,
  WatermarkPosition,
  WatermarkSettings,
  WatermarkTextColor,
} from '../types/watermark';
import {
  processLogoWhiteBackground,
  readLogoFileAsDataUrl,
} from '../utils/watermarkEngine';

interface WatermarkSettingsPanelProps {
  settings: WatermarkSettings;
  onChange: (next: WatermarkSettings) => void;
  storageWarning: string | null;
  disabled?: boolean;
}

const MODE_OPTIONS: { value: WatermarkMode; label: string; icon: React.ReactNode }[] = [
  { value: 'logo-text', label: 'Logo + Teks', icon: <Layers className="w-3.5 h-3.5" /> },
  { value: 'logo-only', label: 'Logo Saja', icon: <ImageIcon className="w-3.5 h-3.5" /> },
  { value: 'text-only', label: 'Teks Saja', icon: <Type className="w-3.5 h-3.5" /> },
];

const POSITION_OPTIONS: { value: WatermarkPosition; label: string }[] = [
  { value: 'bottom-right', label: 'Pojok Kanan Bawah' },
  { value: 'bottom-left', label: 'Pojok Kiri Bawah' },
  { value: 'center', label: 'Tengah' },
  { value: 'tiled', label: 'Berulang Diagonal' },
];

export const WatermarkSettingsPanel: React.FC<WatermarkSettingsPanelProps> = ({
  settings,
  onChange,
  storageWarning,
  disabled = false,
}) => {
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [isProcessingLogo, setIsProcessingLogo] = useState(false);

  const showLogoControls = settings.mode === 'logo-text' || settings.mode === 'logo-only';
  const showTextControls = settings.mode === 'logo-text' || settings.mode === 'text-only';
  const activeLogoPreview = settings.removeWhiteBg
    ? settings.logoProcessedDataUrl || settings.logoRawDataUrl
    : settings.logoRawDataUrl;

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setLogoError(null);
    setIsProcessingLogo(true);
    try {
      const rawDataUrl = await readLogoFileAsDataUrl(file);
      let processedDataUrl: string | null = rawDataUrl;
      if (settings.removeWhiteBg) {
        processedDataUrl = await processLogoWhiteBackground(
          rawDataUrl,
          settings.whiteBgTolerance
        );
      }
      onChange({
        ...settings,
        logoRawDataUrl: rawDataUrl,
        logoProcessedDataUrl: processedDataUrl,
        logoFileName: file.name,
      });
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'Gagal membaca file logo.');
    } finally {
      setIsProcessingLogo(false);
    }
  };

  const handleToggleRemoveWhiteBg = async (checked: boolean) => {
    if (!settings.logoRawDataUrl) {
      onChange({ ...settings, removeWhiteBg: checked });
      return;
    }

    if (!checked) {
      onChange({
        ...settings,
        removeWhiteBg: false,
      });
      return;
    }

    setIsProcessingLogo(true);
    try {
      const processedDataUrl = await processLogoWhiteBackground(
        settings.logoRawDataUrl,
        settings.whiteBgTolerance
      );
      onChange({
        ...settings,
        removeWhiteBg: true,
        logoProcessedDataUrl: processedDataUrl,
      });
    } catch {
      onChange({ ...settings, removeWhiteBg: true });
    } finally {
      setIsProcessingLogo(false);
    }
  };

  const handleToleranceChange = async (tolerance: number) => {
    onChange({ ...settings, whiteBgTolerance: tolerance });
    if (settings.removeWhiteBg && settings.logoRawDataUrl) {
      try {
        const processedDataUrl = await processLogoWhiteBackground(
          settings.logoRawDataUrl,
          tolerance
        );
        onChange({
          ...settings,
          whiteBgTolerance: tolerance,
          logoProcessedDataUrl: processedDataUrl,
        });
      } catch {
        // Ignore transient canvas processing error while dragging slider
      }
    }
  };

  const handleClearLogo = () => {
    setLogoError(null);
    onChange({
      ...settings,
      logoRawDataUrl: null,
      logoProcessedDataUrl: null,
      logoFileName: null,
    });
  };

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Pengaturan Watermark</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Otomatis diterapkan pada dimensi asli penuh setiap foto
          </p>
        </div>
      </div>

      {/* Mode Watermark */}
      <div className="space-y-2">
        <label className="block text-xs font-medium text-slate-700">Mode Watermark</label>
        <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
          {MODE_OPTIONS.map((opt) => {
            const active = settings.mode === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                disabled={disabled}
                onClick={() => onChange({ ...settings, mode: opt.value })}
                className={`flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.icon}
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Upload Logo Custom */}
      {showLogoControls && (
        <div className="space-y-3 pt-1 border-t border-slate-100">
          <div className="flex items-center justify-between pt-2">
            <label className="block text-xs font-medium text-slate-700">Logo Custom</label>
            {settings.logoFileName && (
              <span className="text-xs text-slate-500 truncate max-w-[180px]" title={settings.logoFileName}>
                {settings.logoFileName}
              </span>
            )}
          </div>

          <input
            ref={logoInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            onChange={handleLogoUpload}
            className="hidden"
            disabled={disabled}
          />

          {activeLogoPreview ? (
            <div className="flex items-center gap-3 p-3 rounded-lg border border-slate-200 bg-slate-50">
              <div
                className="w-16 h-16 rounded-md border border-slate-200 shrink-0 flex items-center justify-center overflow-hidden p-1.5"
                style={{
                  backgroundImage:
                    'linear-gradient(45deg, #e2e8f0 25%, transparent 25%), linear-gradient(-45deg, #e2e8f0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e2e8f0 75%), linear-gradient(-45deg, transparent 75%, #e2e8f0 75%)',
                  backgroundSize: '12px 12px',
                  backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0',
                  backgroundColor: '#ffffff',
                }}
              >
                <img
                  src={activeLogoPreview}
                  alt="Preview logo watermark"
                  className="max-w-full max-h-full object-contain"
                />
              </div>

              <div className="flex-1 min-w-0 space-y-2">
                <p className="text-xs text-slate-600 leading-snug">
                  Tersimpan otomatis di browser (<span className="font-mono">localStorage</span>).
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={disabled || isProcessingLogo}
                    onClick={() => logoInputRef.current?.click()}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    Ganti Logo
                  </button>
                  <button
                    type="button"
                    disabled={disabled || isProcessingLogo}
                    onClick={handleClearLogo}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={disabled || isProcessingLogo}
              onClick={() => logoInputRef.current?.click()}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 border border-dashed border-slate-300 rounded-lg text-xs font-medium text-slate-700 hover:border-blue-500 hover:bg-blue-50/40 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Upload className="w-4 h-4 text-slate-500" />
              <span>Unggah Gambar Logo (PNG, JPG, WebP, SVG)</span>
            </button>
          )}

          {/* Hapus Latar Belakang Putih Otomatis */}
          <div className="space-y-2.5">
            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={settings.removeWhiteBg}
                disabled={disabled || isProcessingLogo}
                onChange={(e) => handleToggleRemoveWhiteBg(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
              />
              <span className="text-xs text-slate-700 leading-relaxed">
                <span className="font-medium text-slate-900">Hapus Latar Belakang Putih Otomatis</span>
                <span className="block text-slate-500">
                  Menjadikan area putih/terang di sekitar logo transparan via Canvas.
                </span>
              </span>
            </label>

            {settings.removeWhiteBg && (
              <div className="pl-6 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600">Toleransi Warna Putih</span>
                  <span className="font-mono font-medium text-slate-900 tabular-nums">
                    {settings.whiteBgTolerance}
                  </span>
                </div>
                <input
                  type="range"
                  min={8}
                  max={85}
                  step={1}
                  disabled={disabled}
                  value={settings.whiteBgTolerance}
                  onChange={(e) => handleToleranceChange(Number(e.target.value))}
                  className="w-full saas-slider"
                />
              </div>
            )}
          </div>

          {(logoError || storageWarning) && (
            <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>{logoError || storageWarning}</span>
            </div>
          )}
        </div>
      )}

      {/* Teks Watermark */}
      {showTextControls && (
        <div className="space-y-3 pt-3 border-t border-slate-100">
          <div className="space-y-1.5">
            <label htmlFor="watermark-text-input" className="block text-xs font-medium text-slate-700">
              Teks Watermark
            </label>
            <input
              id="watermark-text-input"
              type="text"
              disabled={disabled}
              value={settings.text}
              onChange={(e) => onChange({ ...settings, text: e.target.value })}
              placeholder="Contoh: © Studio Dokumentasi (kosongkan jika tanpa teks)"
              className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 disabled:bg-slate-50"
            />
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-700">Warna Teks</span>
            <div className="inline-flex p-0.5 bg-slate-100 rounded-lg">
              {(['light', 'dark'] as WatermarkTextColor[]).map((c) => {
                const active = settings.textColor === c;
                return (
                  <button
                    key={c}
                    type="button"
                    disabled={disabled}
                    onClick={() => onChange({ ...settings, textColor: c })}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {c === 'light' ? 'Putih' : 'Gelap'}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Posisi */}
      <div className="space-y-2 pt-3 border-t border-slate-100">
        <label className="block text-xs font-medium text-slate-700">Posisi Watermark</label>
        <div className="grid grid-cols-2 gap-1.5">
          {POSITION_OPTIONS.map((pos) => {
            const active = settings.position === pos.value;
            return (
              <button
                key={pos.value}
                type="button"
                disabled={disabled}
                onClick={() => onChange({ ...settings, position: pos.value })}
                className={`px-3 py-2 text-xs font-medium rounded-lg border text-left transition-colors whitespace-nowrap truncate cursor-pointer disabled:opacity-50 ${
                  active
                    ? 'border-blue-600 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {pos.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Ukuran & Transparansi */}
      <div className="space-y-4 pt-3 border-t border-slate-100">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="size-slider" className="font-medium text-slate-700">
              Ukuran Watermark (% lebar foto)
            </label>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {settings.sizePercent}%
            </span>
          </div>
          <input
            id="size-slider"
            type="range"
            min={5}
            max={50}
            step={1}
            disabled={disabled}
            value={settings.sizePercent}
            onChange={(e) => onChange({ ...settings, sizePercent: Number(e.target.value) })}
            className="w-full saas-slider"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="opacity-slider" className="font-medium text-slate-700">
              Transparansi / Opacity
            </label>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {settings.opacityPercent}%
            </span>
          </div>
          <input
            id="opacity-slider"
            type="range"
            min={10}
            max={100}
            step={1}
            disabled={disabled}
            value={settings.opacityPercent}
            onChange={(e) => onChange({ ...settings, opacityPercent: Number(e.target.value) })}
            className="w-full saas-slider"
          />
        </div>
      </div>
    </section>
  );
};
