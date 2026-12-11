import React, { useMemo, useRef, useState } from 'react';
import {
  UploadCloud,
  Play,
  Pause,
  RotateCcw,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Loader2,
  ExternalLink,
  Search,
  FlaskConical,
} from 'lucide-react';
import type { BatchFileItem, BatchFileStatus, PreparedBatchFolder } from '../types/watermark';
import { formatBytes } from '../utils/watermarkEngine';

interface BatchQueueWorkspaceProps {
  items: BatchFileItem[];
  isRunning: boolean;
  isPaused: boolean;
  concurrency: number;
  onChangeConcurrency: (val: number) => void;
  onAddFiles: (files: File[]) => void;
  onGenerateTestBatch: (count: number) => void;
  onStartUpload: () => void;
  onPauseUpload: () => void;
  onResumeUpload: () => void;
  onRetryFailed: () => void;
  onRetrySingle: (id: string) => void;
  onClearCompleted: () => void;
  onResetQueue: () => void;
  preparedFolder: PreparedBatchFolder | null;
  batchError: string | null;
}

type StatusFilter = 'all' | BatchFileStatus;

const PAGE_SIZE = 50;

export const BatchQueueWorkspace: React.FC<BatchQueueWorkspaceProps> = ({
  items,
  isRunning,
  isPaused,
  concurrency,
  onChangeConcurrency,
  onAddFiles,
  onGenerateTestBatch,
  onStartUpload,
  onPauseUpload,
  onResumeUpload,
  onRetryFailed,
  onRetrySingle,
  onClearCompleted,
  onResetQueue,
  preparedFolder,
  batchError,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  const stats = useMemo(() => {
    let queued = 0;
    let active = 0;
    let success = 0;
    let error = 0;
    for (const item of items) {
      if (item.status === 'queued') queued++;
      else if (item.status === 'processing' || item.status === 'uploading') active++;
      else if (item.status === 'success') success++;
      else if (item.status === 'error') error++;
    }
    const total = items.length;
    const completedOrFailed = success + error;
    const remaining = queued + active;
    const progressPercent = total > 0 ? Math.round((success / total) * 100) : 0;
    return { total, queued, active, success, error, remaining, completedOrFailed, progressPercent };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (q && !item.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, statusFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visibleItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredItems.slice(start, start + PAGE_SIZE);
  }, [filteredItems, safePage]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (fileList && fileList.length > 0) {
      onAddFiles(Array.from(fileList));
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const dropped = Array.from(e.dataTransfer.files).filter((f) =>
      f.type.startsWith('image/') || /\.(jpe?g|png|webp)$/i.test(f.name)
    );
    if (dropped.length > 0) {
      onAddFiles(dropped);
    }
  };

  const renderStatusCell = (item: BatchFileItem) => {
    switch (item.status) {
      case 'queued':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-600">
            <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>Menunggu</span>
          </span>
        );
      case 'processing':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600 shrink-0" />
            <span>Canvas 100%</span>
          </span>
        );
      case 'uploading':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600 shrink-0" />
            <span>Mengunggah</span>
          </span>
        );
      case 'success':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>Berhasil</span>
          </span>
        );
      case 'error':
        return (
          <span
            className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700"
            title={item.errorMessage}
          >
            <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" />
            <span>Gagal</span>
          </span>
        );
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
      {/* Input Tersembunyi Multi-File */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,image/*"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Area Dropzone & Penambahan Batch */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`rounded-xl border-2 border-dashed p-5 transition-colors ${
          isDragging
            ? 'border-blue-600 bg-blue-50/50'
            : 'border-slate-200 bg-slate-50/70 hover:border-slate-300'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-lg bg-white border border-slate-200 flex items-center justify-center shrink-0">
              <UploadCloud className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Antrean Batch Foto (Mendukung 300+ Foto)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                Seret foto ke sini atau pilih banyak file sekaligus. Diproses pada resolusi asli penuh (100% tanpa kompresi) dengan pembersihan memori otomatis.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onGenerateTestBatch(300)}
              disabled={isRunning && !isPaused}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <FlaskConical className="w-3.5 h-3.5 text-slate-500" />
              <span>Simulasi 300 Foto</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UploadCloud className="w-3.5 h-3.5" />
              <span>Pilih Foto Batch</span>
            </button>
          </div>
        </div>
      </div>

      {/* Ringkasan Statistik Tabular & Progress Bar */}
      <div className="space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
            <span className="text-xs text-slate-500 block">Total Antrean</span>
            <span className="text-xl font-semibold text-slate-900 font-mono tabular-nums mt-0.5 block">
              {stats.total}
            </span>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
            <span className="text-xs text-slate-500 block">Berhasil Diunggah</span>
            <span className="text-xl font-semibold text-emerald-700 font-mono tabular-nums mt-0.5 block">
              {stats.success}
            </span>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
            <span className="text-xs text-slate-500 block">Gagal</span>
            <span className="text-xl font-semibold text-red-700 font-mono tabular-nums mt-0.5 block">
              {stats.error}
            </span>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
            <span className="text-xs text-slate-500 block">Sisa Antrean</span>
            <span className="text-xl font-semibold text-slate-900 font-mono tabular-nums mt-0.5 block">
              {stats.remaining}
            </span>
          </div>
        </div>

        {/* Progress Bar Keseluruhan */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-600 font-medium">
              {isRunning && !isPaused
                ? `Memproses ${stats.active} worker paralel...`
                : isPaused
                  ? 'Antrean dijeda sementara'
                  : stats.total > 0 && stats.success === stats.total
                    ? 'Seluruh foto batch berhasil diunggah'
                    : 'Progres Keseluruhan Batch'}
            </span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {stats.progressPercent}% ({stats.success}/{stats.total})
            </span>
          </div>
          <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-600 transition-all duration-200 ease-out"
              style={{ width: `${stats.progressPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Kontrol Eksekusi Worker Pool & Tautan Folder Drive */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100">
        <div className="flex flex-wrap items-center gap-2">
          {!isRunning ? (
            <button
              type="button"
              onClick={onStartUpload}
              disabled={stats.queued === 0}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Mulai Upload ({stats.queued})</span>
            </button>
          ) : isPaused ? (
            <button
              type="button"
              onClick={onResumeUpload}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Lanjutkan</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onPauseUpload}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-amber-900 bg-amber-100 border border-amber-300 rounded-lg hover:bg-amber-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Pause className="w-3.5 h-3.5" />
              <span>Jeda</span>
            </button>
          )}

          {stats.error > 0 && (
            <button
              type="button"
              onClick={onRetryFailed}
              disabled={isRunning && !isPaused}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Retry File Gagal ({stats.error})</span>
            </button>
          )}

          {stats.success > 0 && (
            <button
              type="button"
              onClick={onClearCompleted}
              disabled={isRunning && !isPaused}
              className="px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              Bersihkan Selesai
            </button>
          )}

          {stats.total > 0 && (
            <button
              type="button"
              onClick={onResetQueue}
              disabled={isRunning && !isPaused}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Reset Antrean</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <label htmlFor="concurrency-select" className="text-xs text-slate-600 whitespace-nowrap">
            Worker Paralel:
          </label>
          <select
            id="concurrency-select"
            value={concurrency}
            disabled={isRunning && !isPaused}
            onChange={(e) => onChangeConcurrency(Number(e.target.value))}
            className="px-2.5 py-1.5 text-xs font-mono font-medium text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 disabled:opacity-50"
          >
            <option value={1}>1 proses</option>
            <option value={2}>2 proses</option>
            <option value={3}>3 proses</option>
            <option value={4}>4 proses (Disarankan)</option>
            <option value={6}>6 proses</option>
          </select>
        </div>
      </div>

      {/* Error Batch Level */}
      {batchError && (
        <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
          <span>{batchError}</span>
        </div>
      )}

      {/* Tautan Folder Google Drive Setelah Disiapkan / Selesai */}
      {preparedFolder && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg bg-emerald-50 border border-emerald-200">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-emerald-900">
              Folder Tujuan Siap: {preparedFolder.folderName}
            </p>
            <p className="text-xs text-emerald-700 mt-0.5">
              ID Folder: <span className="font-mono">{preparedFolder.folderId}</span>
              {preparedFolder.isSimulated && ' · Mode Simulasi Lokal'}
            </p>
          </div>
          <a
            href={preparedFolder.folderUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-emerald-900 bg-white border border-emerald-300 rounded-lg hover:bg-emerald-100/60 transition-colors whitespace-nowrap shrink-0"
          >
            <span>Buka Folder Google Drive</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      )}

      {/* Filter & Daftar Status Per File */}
      {items.length > 0 ? (
        <div className="space-y-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'all', label: `Semua (${stats.total})` },
                  { id: 'queued', label: `Menunggu (${stats.queued})` },
                  { id: 'success', label: `Berhasil (${stats.success})` },
                  { id: 'error', label: `Gagal (${stats.error})` },
                ] as { id: StatusFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(tab.id);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    statusFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari nama file..."
                className="w-full pl-8 pr-3 py-1.5 text-xs text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          {/* Tabel Antrean Ringan Berpaginasi */}
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 sticky top-0 z-10">
                  <tr className="text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-3.5 w-12 font-mono">#</th>
                    <th className="py-2.5 px-3.5">Nama File</th>
                    <th className="py-2.5 px-3.5 whitespace-nowrap">Resolusi &amp; Format</th>
                    <th className="py-2.5 px-3.5 text-right whitespace-nowrap">Ukuran</th>
                    <th className="py-2.5 px-3.5 whitespace-nowrap">Status</th>
                    <th className="py-2.5 px-3.5 text-right whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {visibleItems.map((item, idx) => {
                    const rowNumber = (safePage - 1) * PAGE_SIZE + idx + 1;
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-2.5 px-3.5 font-mono text-slate-400 tabular-nums">
                          {rowNumber}
                        </td>
                        <td className="py-2.5 px-3.5 max-w-[220px]">
                          <div className="font-medium text-slate-900 truncate" title={item.name}>
                            {item.name}
                          </div>
                          {item.errorMessage && (
                            <div className="text-[11px] text-red-600 truncate mt-0.5" title={item.errorMessage}>
                              {item.errorMessage}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3.5 font-mono text-slate-600 whitespace-nowrap tabular-nums">
                          {item.width && item.height
                            ? `${item.width}×${item.height}`
                            : 'Asli 100%'}
                          {' · '}
                          {item.outputMimeType.replace('image/', '').toUpperCase()}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono text-slate-600 whitespace-nowrap tabular-nums">
                          {item.outputSize
                            ? `${formatBytes(item.originalSize)} → ${formatBytes(item.outputSize)}`
                            : formatBytes(item.originalSize)}
                        </td>
                        <td className="py-2.5 px-3.5 whitespace-nowrap">{renderStatusCell(item)}</td>
                        <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                          {item.status === 'error' ? (
                            <button
                              type="button"
                              onClick={() => onRetrySingle(item.id)}
                              disabled={isRunning && !isPaused}
                              className="text-xs font-medium text-blue-600 hover:underline cursor-pointer disabled:opacity-40"
                            >
                              Ulangi
                            </button>
                          ) : item.status === 'success' && item.driveFileUrl ? (
                            <a
                              href={item.driveFileUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-blue-600"
                            >
                              <span>Drive</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="px-3.5 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
                <span className="tabular-nums">
                  Halaman {safePage} dari {totalPages} ({filteredItems.length} file)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-2.5 py-1 bg-white border border-slate-200 rounded hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                  >
                    Sebelumnya
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="px-2.5 py-1 bg-white border border-slate-200 rounded hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                  >
                    Berikutnya
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="py-10 text-center border border-slate-100 rounded-lg bg-slate-50/50">
          <p className="text-sm font-medium text-slate-700">Belum ada foto dalam antrean</p>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            Pilih hingga 300+ foto dari perangkat Anda atau klik Simulasi 300 Foto untuk menguji kecepatan antrean paralel dan pembuatan folder Drive.
          </p>
        </div>
      )}
    </section>
  );
};
