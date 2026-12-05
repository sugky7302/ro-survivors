import { InjectionToken } from '@angular/core';

export interface StoragePort {
  keys(): readonly string[];
  read(key: string): string | null;
  write(key: string, value: string): void;
  remove(key: string): void;
}

export function createBrowserStorage(
  getStorage: () => Storage | null | undefined = () => globalThis.localStorage,
): StoragePort {
  const resolveStorage = () => {
    const storage = getStorage();
    if (!storage) throw new Error('瀏覽器儲存空間無法使用。');
    return storage;
  };

  return {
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

export const browserStorage = createBrowserStorage();

export const LOCAL_STORAGE_PORT = new InjectionToken<StoragePort>('本機儲存介面', {
  providedIn: 'root',
  factory: () => browserStorage,
});
