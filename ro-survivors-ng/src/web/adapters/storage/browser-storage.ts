import { ROOM_TRIAL } from '@web/shared/room-trial';
import { InjectionToken } from '@angular/core';

import type { StoragePort } from './storage-port';

export type { StoragePort } from './storage-port';

/** 每次操作時才取得瀏覽器儲存空間。若無法存取，呼叫端會收到錯誤。 */
export function createBrowserStorage(
  getStorage: () => Storage | null | undefined = () => globalThis.localStorage,
): StoragePort {
  /** 若儲存空間不存在，統一回報無法存取。 */
  const resolveStorage = () => {
    const storage = getStorage();
    if (!storage) throw new Error('瀏覽器儲存空間無法使用。');
    return storage;
  };

  return {
    /** 依瀏覽器提供的順序列出目前所有儲存鍵。 */
    keys() {
      const storage = resolveStorage();
      const keys: string[] = [];
      for (let index = 0; index < storage.length; index++) {
        const key = storage.key(index);
        if (key !== null) keys.push(key);
      }
      return keys;
    },
    read: (key) => resolveStorage().getItem(key),
    write: (key, value) => resolveStorage().setItem(key, value),
    remove: (key) => resolveStorage().removeItem(key),
  };
}

/** 試玩帳號、偏好與結算只留在同一分頁，重新整理即清空。 */
export function createRoomStorage(): StoragePort {
  const data = new Map<string, string>();
  return {
    keys: () => [...data.keys()],
    read: key => data.get(key) ?? null,
    write: (key, value) => data.set(key, value),
    remove: key => data.delete(key),
  };
}

export const browserStorage = ROOM_TRIAL ? createRoomStorage() : createBrowserStorage();

export const LOCAL_STORAGE_PORT = new InjectionToken<StoragePort>('本機儲存介面', {
  providedIn: 'root',
  factory: () => browserStorage,
});
