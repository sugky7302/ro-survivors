import { signal } from '@angular/core';
import type { StoragePort } from './storage-port';

/** 只在明確指定的試玩網址建立分頁內的帳號，重新進入即丟棄。 */
function readTrial() {
  const mode = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('trial');
  if (mode !== 'on' && mode !== 'off') return null;
  return {
    manual: signal(mode === 'on'), core: '', characterId: '', started: false,
    rewardFor: signal(''),
  };
}

export const firstRunTrial = readTrial();

/** 存檔與設定只保留到本頁關閉。任何操作都不碰瀏覽器的永久儲存。 */
export function createTrialStorage(): StoragePort {
  const values = new Map<string, string>();
  return {
    keys: () => [...values.keys()],
    read: key => values.get(key) ?? null,
    write: (key, value) => values.set(key, value),
    remove: key => values.delete(key),
  };
}
