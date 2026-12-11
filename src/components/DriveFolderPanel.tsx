import React from 'react';
import { FolderPlus, FolderOpen, RefreshCw, AlertCircle, LogOut, CheckCircle2 } from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  DriveFolderItem,
  DriveFolderMode,
  DriveIntegrationMode,
  FolderDestinationConfig,
} from '../types/watermark';
import { formatDefaultFolderName } from '../config/driveConfig';
import { GoogleSignInButton } from './GoogleSignInButton';

interface DriveFolderPanelProps {
  destination: FolderDestinationConfig;
  onChange: (next: FolderDestinationConfig) => void;
  folders: DriveFolderItem[];
  isLoadingFolders: boolean;
  folderError: string | null;
  onRefreshFolders: () => void;
  integrationMode: DriveIntegrationMode;
  googleUser: User | null;
  needsGoogleAuth: boolean;
  isSigningIn: boolean;
  authError: string | null;
  onGoogleSignIn: () => void;
  onGoogleSignOut: () => void;
  disabled?: boolean;
}

export const DriveFolderPanel: React.FC<DriveFolderPanelProps> = ({
  destination,
  onChange,
  folders,
  isLoadingFolders,
  folderError,
  onRefreshFolders,
  integrationMode,
  googleUser,
  needsGoogleAuth,
  isSigningIn,
  authError,
  onGoogleSignIn,
  onGoogleSignOut,
  disabled = false,
}) => {
  const defaultPreviewName = formatDefaultFolderName();

  const handleModeChange = (mode: DriveFolderMode) => {
    onChange({ ...destination, mode });
  };

  const isConnectedToGoogleDrive =
    integrationMode === 'google-workspace-oauth' && Boolean(googleUser) && !needsGoogleAuth;

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Folder Tujuan Google Drive</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Disiapkan sekali di awal batch agar semua foto masuk ke folder yang sama
          </p>
        </div>
        <button
          type="button"
          onClick={onRefreshFolders}
          disabled={disabled || isLoadingFolders}
          title="Muat ulang daftar folder Google Drive"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoadingFolders ? 'animate-spin' : ''}`} />
          <span>Muat Ulang</span>
        </button>
      </div>

      {/* Koneksi Akun Google Drive Langsung */}
      <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5">
        {isConnectedToGoogleDrive && googleUser ? (
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Google Drive Terhubung</span>
              </div>
              <p className="text-xs text-slate-600 truncate mt-0.5" title={googleUser.email || ''}>
                {googleUser.email || googleUser.displayName || 'Akun Google'}
              </p>
            </div>
            <button
              type="button"
              onClick={onGoogleSignOut}
              disabled={disabled}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div>
              <p className="text-xs font-semibold text-slate-900">
                Upload Langsung ke Google Drive Anda
              </p>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                {integrationMode === 'google-workspace-oauth'
                  ? 'Masuk dengan akun Google untuk melihat folder Drive dan mengunggah foto langsung.'
                  : 'Saat ini menggunakan mode simulasi/endpoint. Masuk dengan Google untuk langsung upload ke Drive pribadi Anda.'}
              </p>
            </div>
            <GoogleSignInButton
              onClick={onGoogleSignIn}
              isLoading={isSigningIn}
              className="w-full"
            />
          </div>
        )}

        {authError && (
          <div className="flex items-start gap-2 p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
            <span>{authError}</span>
          </div>
        )}
      </div>

      {/* Mode Pilihan Folder */}
      <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
        <button
          type="button"
          disabled={disabled}
          onClick={() => handleModeChange('create-new')}
          className={`flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
            destination.mode === 'create-new'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <FolderPlus className="w-3.5 h-3.5" />
          <span>Buat Folder Baru</span>
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => handleModeChange('existing')}
          className={`flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
            destination.mode === 'existing'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <span>Folder Sudah Ada</span>
        </button>
      </div>

      {destination.mode === 'create-new' ? (
        <div className="space-y-3.5">
          <div className="space-y-1.5">
            <label htmlFor="new-folder-name" className="block text-xs font-medium text-slate-700">
              Nama Folder Baru
            </label>
            <input
              id="new-folder-name"
              type="text"
              disabled={disabled}
              value={destination.newFolderName}
              onChange={(e) => onChange({ ...destination, newFolderName: e.target.value })}
              placeholder={`Otomatis: ${defaultPreviewName}`}
              className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 disabled:bg-slate-50"
            />
            <p className="text-xs text-slate-500">
              Jika dikosongkan, nama otomatis memakai format{' '}
              <span className="font-mono text-slate-700">Watermark_YYYY-MM-DD_HH-mm</span>.
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="parent-folder-select" className="block text-xs font-medium text-slate-700">
              Folder Induk (Lokasi Pembuatan)
            </label>
            <select
              id="parent-folder-select"
              disabled={disabled || isLoadingFolders}
              value={destination.parentFolderId}
              onChange={(e) => onChange({ ...destination, parentFolderId: e.target.value })}
              className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 disabled:bg-slate-50"
            >
              {folders.map((folder) => (
                <option key={folder.id} value={folder.id}>
                  {folder.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <label htmlFor="existing-folder-select" className="block text-xs font-medium text-slate-700">
            Pilih Folder Tujuan di Google Drive
          </label>
          <select
            id="existing-folder-select"
            disabled={disabled || isLoadingFolders}
            value={destination.existingFolderId}
            onChange={(e) => onChange({ ...destination, existingFolderId: e.target.value })}
            className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 disabled:bg-slate-50"
          >
            {folders.map((folder) => (
              <option key={folder.id} value={folder.id}>
                {folder.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {folderError && (
        <div className="flex items-start gap-2 p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
          <span>{folderError}</span>
        </div>
      )}
    </section>
  );
};
