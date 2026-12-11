import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  BatchFileItem,
  DriveEndpointConfig,
  DriveFolderItem,
  FolderDestinationConfig,
  PreparedBatchFolder,
  WatermarkSettings,
} from './types/watermark';
import {
  INITIAL_SIMULATED_FOLDERS,
  loadDriveEndpointConfig,
  saveDriveEndpointConfig,
} from './config/driveConfig';
import {
  loadImageElement,
  loadWatermarkSettings,
  resolveOutputMimeType,
  saveWatermarkSettings,
} from './utils/watermarkEngine';
import {
  DriveAuthRequiredError,
  listDriveFolders,
  prepareBatchFolder,
  uploadPhotoToDrive,
} from './services/driveService';
import {
  initGoogleAuth,
  signInWithGoogleDrive,
  signOutGoogleDrive,
} from './services/googleAuth';
import { WatermarkSettingsPanel } from './components/WatermarkSettingsPanel';
import { DriveFolderPanel } from './components/DriveFolderPanel';
import { LivePreviewCard } from './components/LivePreviewCard';
import { BatchQueueWorkspace } from './components/BatchQueueWorkspace';
import { DriveConfigModal } from './components/DriveConfigModal';
import sampleStudioPhoto from './assets/images/sample_event_photo_1797000065731.jpg';

export default function App() {
  const [settings, setSettings] = useState<WatermarkSettings>(() => loadWatermarkSettings());
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [logoElement, setLogoElement] = useState<HTMLImageElement | null>(null);

  const [driveConfig, setDriveConfig] = useState<DriveEndpointConfig>(() =>
    loadDriveEndpointConfig()
  );
  const [isConfigOpen, setIsConfigOpen] = useState(false);

  // Firebase Auth & Google Drive OAuth state (token strictly in-memory via googleAuth.ts)
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [needsGoogleAuth, setNeedsGoogleAuth] = useState<boolean>(true);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [folders, setFolders] = useState<DriveFolderItem[]>(INITIAL_SIMULATED_FOLDERS);
  const [isLoadingFolders, setIsLoadingFolders] = useState(false);
  const [folderError, setFolderError] = useState<string | null>(null);

  const [destination, setDestination] = useState<FolderDestinationConfig>({
    mode: 'create-new',
    newFolderName: '',
    parentFolderId: 'root',
    existingFolderId: 'root',
  });

  const [items, setItems] = useState<BatchFileItem[]>([]);
  const itemsRef = useRef<BatchFileItem[]>([]);
  itemsRef.current = items;

  const [concurrency, setConcurrency] = useState<number>(4);
  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [preparedFolder, setPreparedFolder] = useState<PreparedBatchFolder | null>(null);
  const [batchError, setBatchError] = useState<string | null>(null);

  const isPausedRef = useRef(false);
  const runIdRef = useRef(0);
  const preparedFolderRef = useRef<PreparedBatchFolder | null>(null);
  preparedFolderRef.current = preparedFolder;

  // Listener status autentikasi Google Drive
  useEffect(() => {
    const unsubscribe = initGoogleAuth(
      (user) => {
        setGoogleUser(user);
        setNeedsGoogleAuth(false);
        setAuthError(null);
      },
      () => {
        setNeedsGoogleAuth(true);
      }
    );
    return () => unsubscribe();
  }, []);

  // Simpan pengaturan watermark (termasuk logo) ke localStorage
  const handleSettingsChange = useCallback((next: WatermarkSettings) => {
    setSettings(next);
    const res = saveWatermarkSettings(next);
    setStorageWarning(res.saved ? null : res.error || null);
  }, []);

  // Pre-decode elemen logo sekali saja agar ratusan worker Canvas bisa memakainya bersama
  useEffect(() => {
    let active = true;
    const activeLogoSrc = settings.removeWhiteBg
      ? settings.logoProcessedDataUrl || settings.logoRawDataUrl
      : settings.logoRawDataUrl;

    if (!activeLogoSrc) {
      setLogoElement(null);
      return;
    }

    loadImageElement(activeLogoSrc)
      .then((img) => {
        if (active) setLogoElement(img);
      })
      .catch(() => {
        if (active) setLogoElement(null);
      });

    return () => {
      active = false;
    };
  }, [settings.removeWhiteBg, settings.logoProcessedDataUrl, settings.logoRawDataUrl]);

  const refreshFolders = useCallback(async (cfg: DriveEndpointConfig) => {
    if (cfg.integrationMode === 'google-workspace-oauth') {
      // Tunggu sampai user login agar tidak error sebelum masuk
      setFolderError(null);
    }

    setIsLoadingFolders(true);
    setFolderError(null);
    try {
      const list = await listDriveFolders(cfg);
      setFolders(list);
      setDestination((prev) => {
        const parentValid = list.some((f) => f.id === prev.parentFolderId);
        const existingValid = list.some((f) => f.id === prev.existingFolderId);
        return {
          ...prev,
          parentFolderId: parentValid ? prev.parentFolderId : list[0]?.id || 'root',
          existingFolderId: existingValid ? prev.existingFolderId : list[0]?.id || 'root',
        };
      });
    } catch (err) {
      if (err instanceof DriveAuthRequiredError) {
        setNeedsGoogleAuth(true);
        setFolderError(null);
      } else {
        setFolderError(err instanceof Error ? err.message : 'Gagal memuat folder Google Drive.');
      }
    } finally {
      setIsLoadingFolders(false);
    }
  }, []);

  useEffect(() => {
    if (driveConfig.integrationMode === 'google-workspace-oauth' && needsGoogleAuth) {
      return;
    }
    refreshFolders(driveConfig);
  }, [driveConfig, needsGoogleAuth, refreshFolders]);

  const handleGoogleSignIn = useCallback(async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      const result = await signInWithGoogleDrive();
      setGoogleUser(result.user);
      setNeedsGoogleAuth(false);

      // Otomatis alihkan ke mode upload langsung Google Drive saat user masuk
      const nextConfig: DriveEndpointConfig = {
        ...driveConfig,
        integrationMode: 'google-workspace-oauth',
      };
      setDriveConfig(nextConfig);
      saveDriveEndpointConfig(nextConfig);
      setPreparedFolder(null);
      setBatchError(null);
      await refreshFolders(nextConfig);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal masuk dengan akun Google. Pastikan pop-up browser tidak diblokir.';
      setAuthError(msg);
    } finally {
      setIsSigningIn(false);
    }
  }, [driveConfig, refreshFolders]);

  const handleGoogleSignOut = useCallback(async () => {
    await signOutGoogleDrive();
    setGoogleUser(null);
    setNeedsGoogleAuth(true);
    setPreparedFolder(null);
    if (driveConfig.integrationMode === 'google-workspace-oauth') {
      const fallbackConfig: DriveEndpointConfig = {
        ...driveConfig,
        integrationMode: 'local-simulation',
      };
      setDriveConfig(fallbackConfig);
      saveDriveEndpointConfig(fallbackConfig);
      setFolders(INITIAL_SIMULATED_FOLDERS);
    }
  }, [driveConfig]);

  const handleSaveDriveConfig = (next: DriveEndpointConfig) => {
    setDriveConfig(next);
    saveDriveEndpointConfig(next);
    setPreparedFolder(null);
  };

  const handleTestDriveConnection = async (candidate: DriveEndpointConfig) => {
    try {
      const list = await listDriveFolders(candidate);
      return {
        ok: true,
        message: `Koneksi berhasil. Ditemukan ${list.length} folder tujuan.`,
      };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Koneksi gagal.',
      };
    }
  };

  const handleAddFiles = useCallback((files: File[]) => {
    const mapped: BatchFileItem[] = files.map((file, idx) => ({
      id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      name: file.name,
      originalSize: file.size,
      mimeType: file.type || 'image/jpeg',
      outputMimeType: resolveOutputMimeType(file),
      status: 'queued',
    }));

    setItems((prev) => [...prev, ...mapped]);
    setBatchError(null);
  }, []);

  const handleGenerateTestBatch = useCallback(async (count: number) => {
    try {
      const resp = await fetch(sampleStudioPhoto);
      const baseBlob = await resp.blob();
      const generated: BatchFileItem[] = [];
      for (let i = 1; i <= count; i++) {
        const num = String(i).padStart(4, '0');
        const fileName = `Studio_Batch_${num}.jpg`;
        const file = new File([baseBlob], fileName, { type: 'image/jpeg' });
        generated.push({
          id: `sim-${Date.now()}-${i}`,
          file,
          name: fileName,
          originalSize: file.size,
          mimeType: 'image/jpeg',
          outputMimeType: 'image/jpeg',
          status: 'queued',
        });
      }
      setItems((prev) => [...prev, ...generated]);
      setBatchError(null);
    } catch {
      setBatchError('Gagal membuat data uji 300 foto.');
    }
  }, []);

  const updateItem = useCallback((id: string, patch: Partial<BatchFileItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  }, []);

  const executeWorkerPool = useCallback(
    async (targetIds?: string[]) => {
      const currentRunId = ++runIdRef.current;
      isPausedRef.current = false;
      setIsPaused(false);
      setIsRunning(true);
      setBatchError(null);

      try {
        // Langkah 1: Siapkan folder tujuan Google Drive SEKALI saja sebelum batch berjalan
        let targetFolder = preparedFolderRef.current;
        if (!targetFolder) {
          targetFolder = await prepareBatchFolder(destination, folders, driveConfig);
          if (runIdRef.current !== currentRunId) return;
          setPreparedFolder(targetFolder);
          preparedFolderRef.current = targetFolder;
          if (destination.mode === 'create-new') {
            refreshFolders(driveConfig);
          }
        }

        // Langkah 2: Ambil daftar ID yang siap diproses
        const targetSet = targetIds ? new Set(targetIds) : null;
        const queueIds = itemsRef.current
          .filter((it) => it.status === 'queued' && (!targetSet || targetSet.has(it.id)))
          .map((it) => it.id);

        if (queueIds.length === 0) {
          setIsRunning(false);
          return;
        }

        let cursor = 0;
        const workerCount = Math.max(1, Math.min(concurrency, queueIds.length));

        const runWorker = async () => {
          const { processFullResolutionPhoto } = await import('./utils/watermarkEngine');

          while (true) {
            if (isPausedRef.current || runIdRef.current !== currentRunId) {
              break;
            }

            const idx = cursor++;
            if (idx >= queueIds.length) break;

            const itemId = queueIds[idx];
            const item = itemsRef.current.find((x) => x.id === itemId);
            if (!item || item.status !== 'queued') continue;

            const startTs = performance.now();
            updateItem(itemId, { status: 'processing', errorMessage: undefined });

            try {
              const processed = await processFullResolutionPhoto(
                item.file,
                settings,
                logoElement
              );

              if (runIdRef.current !== currentRunId) break;

              updateItem(itemId, {
                status: 'uploading',
                width: processed.width,
                height: processed.height,
                outputSize: processed.blob.size,
                outputMimeType: processed.outputMimeType,
              });

              const uploaded = await uploadPhotoToDrive({
                blob: processed.blob,
                fileName: item.name,
                mimeType: processed.outputMimeType,
                folderId: targetFolder.folderId,
                config: driveConfig,
              });

              updateItem(itemId, {
                status: 'success',
                driveFileId: uploaded.fileId,
                driveFileUrl: uploaded.fileUrl,
                durationMs: Math.round(performance.now() - startTs),
              });
            } catch (err) {
              if (err instanceof DriveAuthRequiredError) {
                setNeedsGoogleAuth(true);
                setBatchError(err.message);
                isPausedRef.current = true;
                setIsPaused(true);
                // Kembalikan item ke queued agar bisa langsung dilanjutkan setelah login ulang
                updateItem(itemId, { status: 'queued', errorMessage: undefined });
                break;
              }
              updateItem(itemId, {
                status: 'error',
                errorMessage: err instanceof Error ? err.message : 'Gagal memproses/mengunggah file.',
                durationMs: Math.round(performance.now() - startTs),
              });
            }

            // Lepaskan kendali sebentar ke event loop agar UI tetap responsif pada batch 300+ foto
            await new Promise((r) => setTimeout(r, 0));
          }
        };

        await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
      } catch (err) {
        if (err instanceof DriveAuthRequiredError) {
          setNeedsGoogleAuth(true);
        }
        setBatchError(
          err instanceof Error
            ? err.message
            : 'Gagal menyiapkan folder tujuan Google Drive.'
        );
      } finally {
        if (runIdRef.current === currentRunId && !isPausedRef.current) {
          setIsRunning(false);
        }
      }
    },
    [concurrency, destination, driveConfig, folders, logoElement, refreshFolders, settings, updateItem]
  );

  const handlePauseUpload = () => {
    isPausedRef.current = true;
    setIsPaused(true);
  };

  const handleResumeUpload = () => {
    executeWorkerPool();
  };

  const handleRetryFailed = () => {
    const failedIds = itemsRef.current.filter((i) => i.status === 'error').map((i) => i.id);
    if (failedIds.length === 0) return;
    const nextItems = itemsRef.current.map((it) =>
      it.status === 'error' ? { ...it, status: 'queued' as const, errorMessage: undefined } : it
    );
    itemsRef.current = nextItems;
    setItems(nextItems);
    executeWorkerPool(failedIds);
  };

  const handleRetrySingle = (id: string) => {
    const nextItems = itemsRef.current.map((it) =>
      it.id === id ? { ...it, status: 'queued' as const, errorMessage: undefined } : it
    );
    itemsRef.current = nextItems;
    setItems(nextItems);
    executeWorkerPool([id]);
  };

  const handleClearCompleted = () => {
    setItems((prev) => prev.filter((it) => it.status !== 'success'));
  };

  const handleResetQueue = () => {
    runIdRef.current++;
    isPausedRef.current = false;
    setIsRunning(false);
    setIsPaused(false);
    setItems([]);
    setPreparedFolder(null);
    setBatchError(null);
  };

  const connectionLabel = useMemo(() => {
    if (driveConfig.integrationMode === 'google-workspace-oauth') {
      if (googleUser && !needsGoogleAuth) {
        return `Google Drive (${googleUser.email || googleUser.displayName || 'Terhubung'})`;
      }
      return 'Google Drive (Perlu Masuk Akun Google)';
    }
    if (driveConfig.integrationMode === 'local-simulation') {
      return 'Mode Uji Coba Lokal (Simulasi Aman)';
    }
    if (driveConfig.integrationMode === 'apps-script-webhook') {
      return driveConfig.endpointUrl.trim()
        ? 'Terhubung ke Endpoint Webhook / Apps Script'
        : 'Endpoint Webhook Belum Diisi';
    }
    return driveConfig.oauthAccessToken.trim()
      ? 'Google Drive REST API v3 Aktif'
      : 'Token OAuth Drive Belum Diisi';
  }, [driveConfig, googleUser, needsGoogleAuth]);

  const queueSummary = useMemo(() => {
    const total = items.length;
    const done = items.filter((i) => i.status === 'success').length;
    const failed = items.filter((i) => i.status === 'error').length;
    if (total === 0) return 'Antrean kosong';
    return `${done}/${total} selesai${failed > 0 ? ` · ${failed} gagal` : ''}`;
  }, [items]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Header 3-Zona Bersih & Responsif */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            Auto Watermark &amp; Drive Uploader
          </h1>

          <div className="hidden md:flex items-center gap-2.5 text-xs text-slate-600 truncate">
            <span className="font-medium text-slate-800 truncate">{connectionLabel}</span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span className="font-mono tabular-nums whitespace-nowrap">{queueSummary}</span>
          </div>

          <button
            type="button"
            onClick={() => setIsConfigOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Konfigurasi Drive</span>
          </button>
        </div>
      </header>

      {/* Workspace Utama */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6">
        <div className="flex flex-col lg:flex-row items-start gap-6">
          {/* Kolom Kiri: Pengaturan Watermark & Folder Drive */}
          <aside className="w-full lg:w-[390px] xl:w-[420px] shrink-0 space-y-6">
            <WatermarkSettingsPanel
              settings={settings}
              onChange={handleSettingsChange}
              storageWarning={storageWarning}
              disabled={isRunning && !isPaused}
            />

            <DriveFolderPanel
              destination={destination}
              onChange={(next) => {
                setDestination(next);
                setPreparedFolder(null);
              }}
              folders={folders}
              isLoadingFolders={isLoadingFolders}
              folderError={folderError}
              onRefreshFolders={() => refreshFolders(driveConfig)}
              integrationMode={driveConfig.integrationMode}
              googleUser={googleUser}
              needsGoogleAuth={needsGoogleAuth}
              isSigningIn={isSigningIn}
              authError={authError}
              onGoogleSignIn={handleGoogleSignIn}
              onGoogleSignOut={handleGoogleSignOut}
              disabled={isRunning && !isPaused}
            />
          </aside>

          {/* Kolom Kanan: Live Preview & Antrean Batch */}
          <div className="flex-1 min-w-0 w-full space-y-6">
            <LivePreviewCard
              items={items}
              settings={settings}
              logoElement={logoElement}
            />

            <BatchQueueWorkspace
              items={items}
              isRunning={isRunning}
              isPaused={isPaused}
              concurrency={concurrency}
              onChangeConcurrency={setConcurrency}
              onAddFiles={handleAddFiles}
              onGenerateTestBatch={handleGenerateTestBatch}
              onStartUpload={() => executeWorkerPool()}
              onPauseUpload={handlePauseUpload}
              onResumeUpload={handleResumeUpload}
              onRetryFailed={handleRetryFailed}
              onRetrySingle={handleRetrySingle}
              onClearCompleted={handleClearCompleted}
              onResetQueue={handleResetQueue}
              preparedFolder={preparedFolder}
              batchError={batchError}
            />
          </div>
        </div>
      </main>

      <DriveConfigModal
        isOpen={isConfigOpen}
        config={driveConfig}
        googleUser={googleUser}
        needsGoogleAuth={needsGoogleAuth}
        isSigningIn={isSigningIn}
        onGoogleSignIn={handleGoogleSignIn}
        onGoogleSignOut={handleGoogleSignOut}
        onSave={handleSaveDriveConfig}
        onClose={() => setIsConfigOpen(false)}
        onTestConnection={handleTestDriveConnection}
      />
    </div>
  );
}
