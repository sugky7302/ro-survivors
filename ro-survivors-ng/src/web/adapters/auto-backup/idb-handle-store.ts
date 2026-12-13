/**
 * 資料夾 handle 的 IndexedDB 儲存（handle 無法放進 localStorage）。
 * 資料庫 `ro-survivors-backup`、store `handles`、固定鍵 `dir`。
 */
import { Injectable } from '@angular/core';
import type { BackupDirectoryHandlePort, BackupHandleStorePort } from './backup.types';

export const BACKUP_DB_NAME = 'ro-survivors-backup';
export const BACKUP_DB_STORE = 'handles';
export const BACKUP_HANDLE_KEY = 'dir';

/** 開啟備份目錄資料庫，必要時建立儲存區。 */
function openDatabase(factory: IDBFactory | undefined): Promise<IDBDatabase> {
  if (!factory) return Promise.reject(new Error('IndexedDB 不可用'));
  return new Promise((resolve, reject) => {
    const request = factory.open(BACKUP_DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(BACKUP_DB_STORE)) db.createObjectStore(BACKUP_DB_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB 開啟失敗'));
  });
}

/** 在指定模式中執行資料庫操作並管理連線。 */
function runTransaction<T>(
  db: IDBDatabase,
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(BACKUP_DB_STORE, mode);
    const request = action(transaction.objectStore(BACKUP_DB_STORE));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB 操作失敗'));
    transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB 交易中止'));
  });
}

/** 以瀏覽器 IndexedDB 儲存資料夾 handle。 */
@Injectable({ providedIn: 'root' })
export class IdbBackupHandleStore implements BackupHandleStorePort {
  /** 取得目前環境可用的 IndexedDB 工廠。 */
  private factory(): IDBFactory | undefined {
    return typeof indexedDB === 'undefined' ? undefined : indexedDB;
  }

  /** 還原先前選定的備份目錄。 */
  async read(): Promise<BackupDirectoryHandlePort | null> {
    try {
      const db = await openDatabase(this.factory());
      const value = await runTransaction<unknown>(db, 'readonly', (store) => store.get(BACKUP_HANDLE_KEY));
      db.close();
      return (value as BackupDirectoryHandlePort | undefined) ?? null;
    } catch {
      return null;
    }
  }

  /** 持久保存目錄控制代碼，不複製檔案。 */
  async write(handle: BackupDirectoryHandlePort): Promise<void> {
    const db = await openDatabase(this.factory());
    await runTransaction(db, 'readwrite', (store) => store.put(handle, BACKUP_HANDLE_KEY));
    db.close();
  }

  /** 移除目錄控制代碼，保留資料夾內容。 */
  async clear(): Promise<void> {
    try {
      const db = await openDatabase(this.factory());
      await runTransaction(db, 'readwrite', (store) => store.delete(BACKUP_HANDLE_KEY));
      db.close();
    } catch {
      // 清除失敗不影響停用流程。
    }
  }
}
