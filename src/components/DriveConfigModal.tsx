import React, { useEffect, useState } from 'react';
import { X, Check, Copy, Plug, AlertCircle, CheckCircle2, LogOut } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { DriveEndpointConfig, DriveIntegrationMode } from '../types/watermark';
import { APPS_SCRIPT_SAMPLE_CODE } from '../config/driveConfig';
import { GoogleSignInButton } from './GoogleSignInButton';

interface DriveConfigModalProps {
  isOpen: boolean;
  config: DriveEndpointConfig;
  googleUser: User | null;
  needsGoogleAuth: boolean;
  isSigningIn: boolean;
  onGoogleSignIn: () => Promise<void>;
  onGoogleSignOut: () => Promise<void>;
  onSave: (next: DriveEndpointConfig) => void;
  onClose: () => void;
  onTestConnection: (candidate: DriveEndpointConfig) => Promise<{ ok: boolean; message: string }>;
}

const INTEGRATION_MODES: {
  id: DriveIntegrationMode;
  title: string;
  desc: string;
}[] = [
  {
    id: 'google-workspace-oauth',
    title: 'Akun Google Drive Saya (Login Google)',
    desc: 'Cara termudah: masuk dengan akun Google Anda untuk melihat folder dan mengunggah foto resolusi penuh langsung ke Google Drive.',
  },
  {
    id: 'local-simulation',
    title: 'Mode Uji Coba Lokal (Simulasi Aman)',
    desc: 'Menguji seluruh pipeline Canvas resolusi penuh, pembuatan folder, dan antrean 300+ foto tanpa memerlukan endpoint eksternal.',
  },
  {
    id: 'apps-script-webhook',
    title: 'Google Apps Script / Backend Webhook',
    desc: 'Mengirim folder & file terwatermark ke URL Web App Google Apps Script atau endpoint API server Anda sendiri.',
  },
  {
    id: 'google-drive-rest',
    title: 'Google Drive REST API v3 (Token Manual)',
    desc: 'Upload multipart ke Google Drive API menggunakan Access Token OAuth 2.0 manual (hanya di memori sesi ini).',
  },
];

export const DriveConfigModal: React.FC<DriveConfigModalProps> = ({
  isOpen,
  config,
  googleUser,
  needsGoogleAuth,
  isSigningIn,
  onGoogleSignIn,
  onGoogleSignOut,
  onSave,
  onClose,
  onTestConnection,
}) => {
  const [draft, setDraft] = useState<DriveEndpointConfig>(config);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [isTesting, setIsTesting] = useState(false);
  const [showScriptCode, setShowScriptCode] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setDraft(config);
      setTestResult(null);
    }
  }, [isOpen, config]);

  if (!isOpen) return null;

  const handleTest = async () => {
    setIsTesting(true);
    setTestResult(null);
    try {
      const res = await onTestConnection(draft);
      setTestResult(res);
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = () => {
    onSave(draft);
    onClose();
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_SAMPLE_CODE);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Ignore clipboard fallback
    }
  };

  const isGoogleConnected = Boolean(googleUser) && !needsGoogleAuth;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drive-config-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Plug className="w-4 h-4 text-blue-600" />
            <h2 id="drive-config-title" className="text-base font-semibold text-slate-900">
              Konfigurasi Penyimpanan &amp; Endpoint Google Drive
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup konfigurasi"
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          <div className="space-y-2.5">
            <label className="block text-xs font-medium text-slate-700">
              Pilih Mode Integrasi Penyimpanan
            </label>
            <div className="space-y-2">
              {INTEGRATION_MODES.map((m) => {
                const selected = draft.integrationMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setDraft({ ...draft, integrationMode: m.id });
                      setTestResult(null);
                    }}
                    className={`w-full text-left p-3.5 rounded-lg border transition-colors cursor-pointer ${
                      selected
                        ? 'border-blue-600 bg-blue-50/50'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-sm font-semibold text-slate-900">{m.title}</div>
                    <div className="text-xs text-slate-600 mt-0.5 leading-relaxed">{m.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {draft.integrationMode === 'google-workspace-oauth' && (
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
              {isGoogleConnected && googleUser ? (
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Terhubung sebagai {googleUser.email || googleUser.displayName}</span>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Folder dan foto hasil watermark akan diunggah langsung ke Google Drive akun ini.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onGoogleSignOut}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Keluar</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Masuk dengan akun Google Anda agar aplikasi mendapat izin untuk membaca folder tujuan dan mengunggah foto ke Google Drive Anda.
                  </p>
                  <GoogleSignInButton
                    onClick={async () => {
                      await onGoogleSignIn();
                      setTestResult({
                        ok: true,
                        message: 'Akun Google Drive berhasil terhubung. Klik Simpan Konfigurasi untuk mulai menggunakan.',
                      });
                    }}
                    isLoading={isSigningIn}
                  />
                </div>
              )}
            </div>
          )}

          {draft.integrationMode === 'local-simulation' && (
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="sim-latency" className="font-medium text-slate-700">
                    Simulasi Latensi Jaringan per File
                  </label>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {draft.simulationLatencyMs} ms
                  </span>
                </div>
                <input
                  id="sim-latency"
                  type="range"
                  min={50}
                  max={1000}
                  step={10}
                  value={draft.simulationLatencyMs}
                  onChange={(e) =>
                    setDraft({ ...draft, simulationLatencyMs: Number(e.target.value) })
                  }
                  className="w-full saas-slider"
                />
              </div>

              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={draft.simulateRandomErrors}
                  onChange={(e) =>
                    setDraft({ ...draft, simulateRandomErrors: e.target.checked })
                  }
                  className="w-4 h-4 rounded border-slate-300 text-blue-600"
                />
                <span className="text-xs text-slate-700">
                  Simulasikan error acak (~12%) untuk menguji fitur Retry File Gagal
                </span>
              </label>
            </div>
          )}

          {draft.integrationMode === 'apps-script-webhook' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="webhook-url" className="block text-xs font-medium text-slate-700">
                  URL Endpoint Google Apps Script / Backend API
                </label>
                <input
                  id="webhook-url"
                  type="url"
                  value={draft.endpointUrl}
                  onChange={(e) => setDraft({ ...draft, endpointUrl: e.target.value })}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="w-full px-3 py-2 text-sm font-mono text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="webhook-secret" className="block text-xs font-medium text-slate-700">
                  API Key / Secret Token (Opsional)
                </label>
                <input
                  id="webhook-secret"
                  type="password"
                  value={draft.apiKeyOrSecret}
                  onChange={(e) => setDraft({ ...draft, apiKeyOrSecret: e.target.value })}
                  placeholder="Token rahasia opsional untuk validasi endpoint"
                  className="w-full px-3 py-2 text-sm font-mono text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-3.5 py-2 bg-slate-50 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setShowScriptCode((v) => !v)}
                    className="text-xs font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
                  >
                    {showScriptCode
                      ? 'Sembunyikan Contoh Kode Apps Script'
                      : 'Lihat Contoh Kode Google Apps Script Web App'}
                  </button>
                  {showScriptCode && (
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline cursor-pointer"
                    >
                      {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedCode ? 'Tersalin' : 'Salin Kode'}</span>
                    </button>
                  )}
                </div>
                {showScriptCode && (
                  <pre className="p-3.5 text-[11px] leading-relaxed bg-slate-950 text-slate-100 overflow-x-auto max-h-56">
                    <code>{APPS_SCRIPT_SAMPLE_CODE}</code>
                  </pre>
                )}
              </div>
            </div>
          )}

          {draft.integrationMode === 'google-drive-rest' && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label htmlFor="oauth-token" className="block text-xs font-medium text-slate-700">
                  Google OAuth 2.0 Access Token
                </label>
                <input
                  id="oauth-token"
                  type="password"
                  value={draft.oauthAccessToken}
                  onChange={(e) => setDraft({ ...draft, oauthAccessToken: e.target.value })}
                  placeholder="ya29.a0..."
                  className="w-full px-3 py-2 text-sm font-mono text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Upload menggunakan <span className="font-mono">multipart/form-data</span> langsung ke{' '}
                <span className="font-mono">googleapis.com/upload/drive/v3/files</span> tanpa disimpan di localStorage.
              </p>
            </div>
          )}

          {testResult && (
            <div
              className={`flex items-start gap-2 p-3 rounded-lg border text-xs ${
                testResult.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              )}
              <span>{testResult.message}</span>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleTest}
            disabled={isTesting}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
          >
            {isTesting ? 'Menguji Koneksi...' : 'Uji Koneksi & Muat Folder'}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Simpan Konfigurasi
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
