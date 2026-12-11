export type WatermarkMode = 'logo-text' | 'logo-only' | 'text-only';

export type WatermarkPosition = 'bottom-right' | 'bottom-left' | 'center' | 'tiled';

export type WatermarkTextColor = 'light' | 'dark';

export interface WatermarkSettings {
  mode: WatermarkMode;
  text: string;
  position: WatermarkPosition;
  sizePercent: number; // % of photo width (e.g. 5 to 60)
  opacityPercent: number; // 10 to 100
  textColor: WatermarkTextColor;
  removeWhiteBg: boolean;
  whiteBgTolerance: number; // 8 to 85
  logoRawDataUrl: string | null;
  logoProcessedDataUrl: string | null;
  logoFileName: string | null;
}

export type DriveFolderMode = 'create-new' | 'existing';

export interface DriveFolderItem {
  id: string;
  name: string;
  parentId?: string;
  url?: string;
  createdAt?: string;
}

export interface FolderDestinationConfig {
  mode: DriveFolderMode;
  newFolderName: string;
  parentFolderId: string; // 'root' or folder id
  existingFolderId: string;
}

export type BatchFileStatus = 'queued' | 'processing' | 'uploading' | 'success' | 'error';

export interface BatchFileItem {
  id: string;
  file: File;
  name: string;
  originalSize: number;
  mimeType: string;
  outputMimeType: string;
  status: BatchFileStatus;
  width?: number;
  height?: number;
  outputSize?: number;
  durationMs?: number;
  driveFileId?: string;
  driveFileUrl?: string;
  errorMessage?: string;
}

export type DriveIntegrationMode =
  | 'google-workspace-oauth'
  | 'local-simulation'
  | 'apps-script-webhook'
  | 'google-drive-rest';

export interface DriveEndpointConfig {
  integrationMode: DriveIntegrationMode;
  endpointUrl: string;
  apiKeyOrSecret: string;
  oauthAccessToken: string;
  simulationLatencyMs: number;
  simulateRandomErrors: boolean;
}

export interface PreparedBatchFolder {
  folderId: string;
  folderName: string;
  folderUrl: string;
  isSimulated: boolean;
}
