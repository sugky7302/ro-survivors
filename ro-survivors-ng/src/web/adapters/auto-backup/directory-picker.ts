/**
 * File System Access API 的實際實作：瀏覽器 `showDirectoryPicker` 與 `FileSystemDirectoryHandle` → Port。
 * 只在使用者按下「選擇備份資料夾」或「重新啟用」時呼叫（需要手勢）。
 */
import type { BackupDirectoryHandlePort, BackupFileHandlePort, DirectoryPickerPort } from './backup.types';

/** 代表必須關閉才能提交內容的瀏覽器寫入串流。 */
interface FsWritable {
  /** 將序列化內容交給尚未關閉的串流。 */
  write(data: string): Promise<void>;
  /** 提交本次備份並停止接受寫入。 */
  close(): Promise<void>;
}

/** 提供存取單一備份檔所需的瀏覽器操作。 */
interface FsFileHandle {
  readonly name: string;
  /** 開啟可提交新備份的串流。 */
  createWritable(): Promise<FsWritable>;
}

/** 限定備份可使用的瀏覽器目錄操作。 */
interface FsDirectoryHandle {
  readonly name: string;
  /** 在背景檢查讀寫授權。 */
  queryPermission?(descriptor: { mode: 'readwrite' }): Promise<PermissionState>;
  /** 由使用者操作要求讀寫授權。 */
  requestPermission?(descriptor: { mode: 'readwrite' }): Promise<PermissionState>;
  /** 依指定的建立選項取得備份檔案。 */
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FsFileHandle>;
  /** 刪除已確認過期的備份。 */
  removeEntry(name: string, options?: { recursive?: boolean }): Promise<void>;
  /** 列舉目錄項目以檢查保留期限。 */
  keys?(): AsyncIterableIterator<string>;
}

/** 將瀏覽器檔案轉為備份寫入介面。 */
function wrapFile(handle: FsFileHandle): BackupFileHandlePort {
  return {
    name: handle.name,
    /** 寫入備份並關閉串流以提交內容。 */
    async writeText(text: string): Promise<void> {
      const writable = await handle.createWritable();
      await writable.write(text);
      await writable.close();
    },
  };
}

/** 把 `FileSystemDirectoryHandle` 包成 Port。 */
export function wrapDirectoryHandle(handle: FsDirectoryHandle): BackupDirectoryHandlePort {
  return {
    name: handle.name,
    /** 查詢權限，不觸發使用者提示。 */
    async queryPermission(): Promise<PermissionState> {
      if (!handle.queryPermission) return 'granted';
      try {
        return await handle.queryPermission({ mode: 'readwrite' });
      } catch {
        return 'prompt';
      }
    },
    /** 只在使用者操作時要求授權。 */
    async requestPermission(): Promise<PermissionState> {
      if (!handle.requestPermission) return 'granted';
      try {
        return await handle.requestPermission({ mode: 'readwrite' });
      } catch {
        return 'prompt';
      }
    },
    /** 取得指定名稱的備份寫入介面。 */
    async getFileHandle(name: string): Promise<BackupFileHandlePort> {
      return wrapFile(await handle.getFileHandle(name, { create: true }));
    },
    /** 依保留規則移除指定檔案。 */
    async removeFileHandle(name: string): Promise<void> {
      try {
        await handle.removeEntry(name);
      } catch {
        // 檔案不存在就算了；保留刪除失敗不影響備份。
      }
    },
    /** 收集目錄項目名稱供控制器篩選。 */
    async listFileNames(): Promise<readonly string[]> {
      if (!handle.keys) return [];
      const names: string[] = [];
      for await (const name of handle.keys()) names.push(name);
      return names;
    },
  };
}

/** `window.showDirectoryPicker` 存在才回傳 picker。 */
export function browserDirectoryPicker(target: Window = window): DirectoryPickerPort | null {
  const scope = target as unknown as {
    showDirectoryPicker?: (options: { mode: 'readwrite'; id: string }) => Promise<unknown>;
  };
  const picker = scope.showDirectoryPicker;
  if (typeof picker !== 'function') return null;
  return {
    showDirectoryPicker: async (options) =>
      wrapDirectoryHandle((await picker.call(scope, options)) as FsDirectoryHandle),
  };
}
