import type { DriveEndpointConfig, DriveFolderItem } from '../types/watermark';

export const WATERMARK_STORAGE_KEY = 'awdu_watermark_settings_v1';
export const DRIVE_CONFIG_STORAGE_KEY = 'awdu_drive_endpoint_config_v1';
export const SIMULATED_FOLDERS_STORAGE_KEY = 'awdu_simulated_drive_folders_v1';

export const DEFAULT_DRIVE_ENDPOINT_CONFIG: DriveEndpointConfig = {
  integrationMode: 'local-simulation',
  endpointUrl: '',
  apiKeyOrSecret: '',
  oauthAccessToken: '',
  simulationLatencyMs: 260,
  simulateRandomErrors: false,
};

export const INITIAL_SIMULATED_FOLDERS: DriveFolderItem[] = [
  {
    id: 'root',
    name: 'My Drive (Root)',
    url: 'https://drive.google.com/drive/my-drive',
  },
  {
    id: 'sim-folder-dokumentasi-2026',
    name: 'Dokumentasi Event & Studio',
    parentId: 'root',
    url: 'https://drive.google.com/drive/folders/sim-folder-dokumentasi-2026',
    createdAt: '2026-11-18T09:30:00Z',
  },
  {
    id: 'sim-folder-akademi-batch',
    name: 'Arsip Pelatihan & Akademi',
    parentId: 'root',
    url: 'https://drive.google.com/drive/folders/sim-folder-akademi-batch',
    createdAt: '2026-12-01T14:15:00Z',
  },
  {
    id: 'sim-folder-klien-vip',
    name: 'Galeri Klien Resolusi Penuh',
    parentId: 'root',
    url: 'https://drive.google.com/drive/folders/sim-folder-klien-vip',
    createdAt: '2026-12-05T11:00:00Z',
  },
];

export function formatDefaultFolderName(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const yyyy = date.getFullYear();
  const mm = pad(date.getMonth() + 1);
  const dd = pad(date.getDate());
  const hh = pad(date.getHours());
  const min = pad(date.getMinutes());
  return `Watermark_${yyyy}-${mm}-${dd}_${hh}-${min}`;
}

export function loadDriveEndpointConfig(): DriveEndpointConfig {
  try {
    const raw = localStorage.getItem(DRIVE_CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_DRIVE_ENDPOINT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<DriveEndpointConfig>;
    return {
      ...DEFAULT_DRIVE_ENDPOINT_CONFIG,
      ...parsed,
    };
  } catch {
    return DEFAULT_DRIVE_ENDPOINT_CONFIG;
  }
}

export function saveDriveEndpointConfig(config: DriveEndpointConfig): void {
  try {
    // Jangan pernah menyimpan access token OAuth di localStorage
    const sanitized: DriveEndpointConfig = {
      ...config,
      oauthAccessToken: '',
    };
    localStorage.setItem(DRIVE_CONFIG_STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export const APPS_SCRIPT_SAMPLE_CODE = `// Contoh Google Apps Script Web App (Deploy as Web App -> Anyone with access)
function doPost(e) {
  try {
    var payload = JSON.parse(e.postData.contents);
    var action = payload.action;

    if (action === 'listFolders') {
      var folders = [{ id: 'root', name: 'My Drive (Root)' }];
      var iter = DriveApp.getFolders();
      var count = 0;
      while (iter.hasNext() && count < 50) {
        var f = iter.next();
        folders.push({ id: f.getId(), name: f.getName(), url: f.getUrl() });
        count++;
      }
      return jsonResponse({ ok: true, folders: folders });
    }

    if (action === 'createFolder') {
      var parent = (!payload.parentFolderId || payload.parentFolderId === 'root')
        ? DriveApp.getRootFolder()
        : DriveApp.getFolderById(payload.parentFolderId);
      var newFolder = parent.createFolder(payload.folderName);
      return jsonResponse({
        ok: true,
        folderId: newFolder.getId(),
        folderName: newFolder.getName(),
        folderUrl: newFolder.getUrl()
      });
    }

    if (action === 'uploadFile') {
      var targetFolder = (!payload.folderId || payload.folderId === 'root')
        ? DriveApp.getRootFolder()
        : DriveApp.getFolderById(payload.folderId);
      var bytes = Utilities.base64Decode(payload.base64Data);
      var blob = Utilities.newBlob(bytes, payload.mimeType, payload.fileName);
      var file = targetFolder.createFile(blob);
      return jsonResponse({
        ok: true,
        fileId: file.getId(),
        fileUrl: file.getUrl()
      });
    }

    return jsonResponse({ ok: false, error: 'Unknown action' });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.toString() });
  }
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}`;
