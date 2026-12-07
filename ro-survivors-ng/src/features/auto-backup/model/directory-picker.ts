/**
 * File System Access API 的實際實作：瀏覽器 `showDirectoryPicker` 與 `FileSystemDirectoryHandle` → Port。
 * 只在使用者按下「選擇備份資料夾」或「重新啟用」時呼叫（需要手勢）。
 */
import type {
  BackupDirectoryHandlePort,
  BackupFileHandlePort,
  DirectoryPickerPort,
} from './backup.types';

interface FsWritable {
  write(data: string): Promise<void>;
  close(): Promise<void>;
}

interface FsFileHandle {
  readonly name: string;
  createWritable(): Promise<FsWritable>;
}

interface FsDirectoryHandle {
  readonly name: string;
  queryPermission?(descriptor: { mode: 'readwrite' }): Promise<PermissionState>;
  requestPermission?(descriptor: { mode: 'readwrite' }): Promise<PermissionState>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FsFileHandle>;
  removeEntry(name: string, options?: { recursive?: boolean }): Promise<void>;
  keys?(): AsyncIterableIterator<string>;
}

function wrapFile(handle: FsFileHandle): BackupFileHandlePort {
  return {
    name: handle.name,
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
    async queryPermission(): Promise<PermissionState> {
      if (!handle.queryPermission) return 'granted';
      try {
        return await handle.queryPermission({ mode: 'readwrite' });
      } catch {
        return 'prompt';
      }
    },
    async requestPermission(): Promise<PermissionState> {
      if (!handle.requestPermission) return 'granted';
      try {
        return await handle.requestPermission({ mode: 'readwrite' });
      } catch {
        return 'prompt';
      }
    },
    async getFileHandle(name: string): Promise<BackupFileHandlePort> {
      return wrapFile(await handle.getFileHandle(name, { create: true }));
    },
    async removeFileHandle(name: string): Promise<void> {
      try {
        await handle.removeEntry(name);
      } catch {
        // 檔案不存在就算了；保留刪除失敗不影響備份。
      }
    },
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
