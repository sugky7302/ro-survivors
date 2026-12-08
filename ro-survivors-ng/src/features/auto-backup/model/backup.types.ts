/**
 * 自動備份的型別與 Port 介面（File System Access API 與 IndexedDB 都以 Port 隔離，方便測試）。
 * 這是原作沒有的新功能（使用者 2026-12-08 決定）。
 */

/** 單一檔案的寫入介面（對應 `FileSystemFileHandle`）。 */
export interface BackupFileHandlePort {
  readonly name: string;
  /** 以 createWritable() 覆寫整份內容。 */
  writeText(text: string): Promise<void>;
}

/** 備份資料夾（對應 `FileSystemDirectoryHandle`）。 */
export interface BackupDirectoryHandlePort {
  readonly name: string;
  /** `queryPermission({mode:'readwrite'})`。 */
  queryPermission(): Promise<PermissionState>;
  /** `requestPermission({mode:'readwrite'})`，需要使用者手勢。 */
  requestPermission(): Promise<PermissionState>;
  /** 取得（必要時建立）檔案。 */
  getFileHandle(name: string): Promise<BackupFileHandlePort>;
  /** 刪除檔案；資料夾不存在該檔時應安靜結束。 */
  removeFileHandle(name: string): Promise<void>;
  /** 列出資料夾內的檔名。 */
  listFileNames(): Promise<readonly string[]>;
}

/** `window.showDirectoryPicker` 的最小介面。 */
export interface DirectoryPickerPort {
  showDirectoryPicker(options: { mode: 'readwrite'; id: string }): Promise<BackupDirectoryHandlePort>;
}

/** 資料夾 handle 的持久化（IndexedDB；handle 無法存進 localStorage）。 */
export interface BackupHandleStorePort {
  read(): Promise<BackupDirectoryHandlePort | null>;
  write(handle: BackupDirectoryHandlePort): Promise<void>;
  clear(): Promise<void>;
}

/** 自動備份的執行結果及目前進度。 */
export const AutoBackupStatus = {
  Unsupported: 'unsupported',
  Unconfigured: 'unconfigured',
  Enabled: 'enabled',
  NeedsPermission: 'needs-permission',
  Failed: 'failed',
} as const;
/** 由 AutoBackupStatus 常數取得可用值。 */
export type AutoBackupStatus = (typeof AutoBackupStatus)[keyof typeof AutoBackupStatus];

export interface AutoBackupState {
  readonly status: AutoBackupStatus;
  /** 已設定的資料夾名稱。 */
  readonly folderName: string | null;
  /** 最後一次成功備份的時間（ISO 字串）。 */
  readonly lastBackupAt: string | null;
  /** 最近一次失敗的原因（僅供除錯與顯示）。 */
  readonly lastError: string | null;
}
