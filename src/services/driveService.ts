import type {
  DriveEndpointConfig,
  DriveFolderItem,
  FolderDestinationConfig,
  PreparedBatchFolder,
} from '../types/watermark';
import {
  formatDefaultFolderName,
  INITIAL_SIMULATED_FOLDERS,
  SIMULATED_FOLDERS_STORAGE_KEY,
} from '../config/driveConfig';
import { clearDriveAccessToken, getDriveAccessToken } from './googleAuth';

export class DriveAuthRequiredError extends Error {
  constructor(message = 'Sesi Google Drive belum aktif atau sudah kedaluwarsa. Silakan masuk ulang dengan Google.') {
    super(message);
    this.name = 'DriveAuthRequiredError';
  }
}

function getSimulatedFolders(): DriveFolderItem[] {
  try {
    const raw = localStorage.getItem(SIMULATED_FOLDERS_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(SIMULATED_FOLDERS_STORAGE_KEY, JSON.stringify(INITIAL_SIMULATED_FOLDERS));
      return INITIAL_SIMULATED_FOLDERS;
    }
    const parsed = JSON.parse(raw) as DriveFolderItem[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_SIMULATED_FOLDERS;
  } catch {
    return INITIAL_SIMULATED_FOLDERS;
  }
}

function saveSimulatedFolders(folders: DriveFolderItem[]): void {
  try {
    localStorage.setItem(SIMULATED_FOLDERS_STORAGE_KEY, JSON.stringify(folders));
  } catch {
    // Ignore quota errors
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('Gagal mengonversi Blob ke Base64.'));
        return;
      }
      const commaIndex = result.indexOf(',');
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };
    reader.onerror = () => reject(new Error('Gagal membaca data file untuk upload.'));
    reader.readAsDataURL(blob);
  });
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function resolveDriveToken(config: DriveEndpointConfig): string {
  if (config.integrationMode === 'google-workspace-oauth') {
    const token = getDriveAccessToken();
    if (!token) {
      throw new DriveAuthRequiredError(
        'Silakan klik "Sign in with Google" terlebih dahulu untuk mengakses Google Drive Anda.'
      );
    }
    return token;
  }

  const manualToken = config.oauthAccessToken.trim();
  if (!manualToken) {
    throw new DriveAuthRequiredError('OAuth Access Token Google Drive belum diisi.');
  }
  return manualToken;
}

function handleDriveHttpError(res: Response, errText: string, mode: DriveEndpointConfig['integrationMode']): never {
  if (res.status === 401) {
    if (mode === 'google-workspace-oauth') {
      clearDriveAccessToken();
    }
    throw new DriveAuthRequiredError(
      'Sesi izin Google Drive kedaluwarsa (401). Silakan klik "Sign in with Google" untuk memperbarui sesi dan lanjutkan upload.'
    );
  }
  throw new Error(`Google Drive API Error (${res.status}): ${errText.slice(0, 140)}`);
}

export async function listDriveFolders(config: DriveEndpointConfig): Promise<DriveFolderItem[]> {
  if (config.integrationMode === 'local-simulation') {
    await delay(150);
    return getSimulatedFolders();
  }

  if (config.integrationMode === 'apps-script-webhook') {
    if (!config.endpointUrl.trim()) {
      throw new Error('URL Endpoint Apps Script / Webhook belum diisi.');
    }

    const res = await fetch(config.endpointUrl.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'listFolders',
        apiKey: config.apiKeyOrSecret || undefined,
      }),
    });

    if (!res.ok) {
      throw new Error(`Endpoint mengembalikan status HTTP ${res.status}`);
    }

    const json = await res.json();
    if (!json.ok || !Array.isArray(json.folders)) {
      throw new Error(json.error || 'Format respons daftar folder tidak valid.');
    }
    return json.folders as DriveFolderItem[];
  }

  // Google Workspace OAuth (Firebase Auth) atau Google Drive REST API v3 manual token
  const accessToken = resolveDriveToken(config);
  const query = encodeURIComponent(
    "mimeType='application/vnd.google-apps.folder' and trashed=false"
  );
  const fields = encodeURIComponent('files(id,name,parents,webViewLink,createdTime)');
  const url = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=${fields}&pageSize=100&orderBy=folder,name`;

  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!res.ok) {
    const errText = await res.text();
    handleDriveHttpError(res, errText, config.integrationMode);
  }

  const data = await res.json();
  const files = Array.isArray(data.files) ? data.files : [];
  const folders: DriveFolderItem[] = [
    {
      id: 'root',
      name: 'My Drive (Root)',
      url: 'https://drive.google.com/drive/my-drive',
    },
    ...files.map(
      (f: {
        id: string;
        name: string;
        parents?: string[];
        webViewLink?: string;
        createdTime?: string;
      }) => ({
        id: f.id,
        name: f.name,
        parentId: f.parents?.[0],
        url: f.webViewLink || `https://drive.google.com/drive/folders/${f.id}`,
        createdAt: f.createdTime,
      })
    ),
  ];

  return folders;
}

/**
 * Menyiapkan folder tujuan sekali saja di awal batch sebelum ratusan foto diproses/diunggah
 * agar seluruh foto dalam satu batch masuk ke folder yang sama.
 */
export async function prepareBatchFolder(
  destination: FolderDestinationConfig,
  existingFolders: DriveFolderItem[],
  config: DriveEndpointConfig
): Promise<PreparedBatchFolder> {
  if (destination.mode === 'existing') {
    const found = existingFolders.find((f) => f.id === destination.existingFolderId);
    const folderId = destination.existingFolderId || 'root';
    const folderName = found?.name || 'My Drive (Root)';
    const folderUrl =
      found?.url ||
      (folderId === 'root'
        ? 'https://drive.google.com/drive/my-drive'
        : `https://drive.google.com/drive/folders/${folderId}`);

    if (
      config.integrationMode === 'google-workspace-oauth' ||
      config.integrationMode === 'google-drive-rest'
    ) {
      // Validasi token tersedia sebelum mulai batch 300+ foto
      resolveDriveToken(config);
    }

    return {
      folderId,
      folderName,
      folderUrl,
      isSimulated: config.integrationMode === 'local-simulation',
    };
  }

  // Mode: Otomatis Buat Folder Baru
  const resolvedName = destination.newFolderName.trim() || formatDefaultFolderName();
  const parentId = destination.parentFolderId || 'root';

  if (config.integrationMode === 'local-simulation') {
    await delay(200);
    const simId = `sim-batch-${Date.now()}`;
    const folderUrl = `https://drive.google.com/drive/folders/${simId}`;
    const current = getSimulatedFolders();
    const newEntry: DriveFolderItem = {
      id: simId,
      name: resolvedName,
      parentId,
      url: folderUrl,
      createdAt: new Date().toISOString(),
    };
    saveSimulatedFolders([current[0], newEntry, ...current.slice(1)]);

    return {
      folderId: simId,
      folderName: resolvedName,
      folderUrl,
      isSimulated: true,
    };
  }

  if (config.integrationMode === 'apps-script-webhook') {
    if (!config.endpointUrl.trim()) {
      throw new Error('URL Endpoint Apps Script / Webhook belum diisi.');
    }

    const res = await fetch(config.endpointUrl.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'createFolder',
        folderName: resolvedName,
        parentFolderId: parentId,
        apiKey: config.apiKeyOrSecret || undefined,
      }),
    });

    if (!res.ok) {
      throw new Error(`Gagal membuat folder (HTTP ${res.status})`);
    }

    const json = await res.json();
    if (!json.ok || !json.folderId) {
      throw new Error(json.error || 'Gagal membuat folder tujuan pada endpoint.');
    }

    return {
      folderId: json.folderId,
      folderName: json.folderName || resolvedName,
      folderUrl: json.folderUrl || `https://drive.google.com/drive/folders/${json.folderId}`,
      isSimulated: false,
    };
  }

  // Google Workspace OAuth / Google Drive REST API v3
  const accessToken = resolveDriveToken(config);
  const metadata: { name: string; mimeType: string; parents?: string[] } = {
    name: resolvedName,
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (parentId && parentId !== 'root') {
    metadata.parents = [parentId];
  }

  const res = await fetch('https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(metadata),
  });

  if (!res.ok) {
    const errText = await res.text();
    handleDriveHttpError(res, errText, config.integrationMode);
  }

  const created = await res.json();
  return {
    folderId: created.id,
    folderName: created.name || resolvedName,
    folderUrl: created.webViewLink || `https://drive.google.com/drive/folders/${created.id}`,
    isSimulated: false,
  };
}

export interface UploadPhotoParams {
  blob: Blob;
  fileName: string;
  mimeType: string;
  folderId: string;
  config: DriveEndpointConfig;
}

export interface UploadPhotoResponse {
  fileId: string;
  fileUrl: string;
}

export async function uploadPhotoToDrive({
  blob,
  fileName,
  mimeType,
  folderId,
  config,
}: UploadPhotoParams): Promise<UploadPhotoResponse> {
  if (config.integrationMode === 'local-simulation') {
    const waitMs = Math.max(40, Math.min(2000, config.simulationLatencyMs || 220));
    await delay(waitMs);

    if (config.simulateRandomErrors && Math.random() < 0.12) {
      throw new Error('Simulasi gangguan jaringan sementara (uji fitur Retry).');
    }

    const fileId = `sim-file-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    return {
      fileId,
      fileUrl: `https://drive.google.com/file/d/${fileId}/view`,
    };
  }

  if (config.integrationMode === 'apps-script-webhook') {
    if (!config.endpointUrl.trim()) {
      throw new Error('URL Endpoint Apps Script / Webhook belum diisi.');
    }

    const base64Data = await blobToBase64(blob);
    const res = await fetch(config.endpointUrl.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'uploadFile',
        folderId,
        fileName,
        mimeType,
        base64Data,
        apiKey: config.apiKeyOrSecret || undefined,
      }),
    });

    if (!res.ok) {
      throw new Error(`Upload gagal pada endpoint (HTTP ${res.status})`);
    }

    const json = await res.json();
    if (!json.ok || !json.fileId) {
      throw new Error(json.error || 'Endpoint gagal menyimpan file.');
    }

    return {
      fileId: json.fileId,
      fileUrl: json.fileUrl || `https://drive.google.com/file/d/${json.fileId}/view`,
    };
  }

  // Google Workspace OAuth / Google Drive REST API v3 Multipart Upload
  const accessToken = resolveDriveToken(config);
  const metadata: { name: string; parents?: string[] } = {
    name: fileName,
  };
  if (folderId && folderId !== 'root') {
    metadata.parents = [folderId];
  }

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', blob, fileName);

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: form,
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    handleDriveHttpError(res, errText, config.integrationMode);
  }

  const uploaded = await res.json();
  return {
    fileId: uploaded.id,
    fileUrl: uploaded.webViewLink || `https://drive.google.com/file/d/${uploaded.id}/view`,
  };
}
