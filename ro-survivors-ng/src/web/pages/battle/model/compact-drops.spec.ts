import { expect, it } from 'vitest';
import type { StoragePort } from '@web/adapters/storage';
import { readCompactDrops, writeCompactDrops } from './battle-shortcuts';

it('使用原作本機鍵跨局存讀略過展示設定，預設關閉', () => {
  const values = new Map<string, string>();
  const storage: StoragePort = {
    keys: () => [...values.keys()],
    read: (key) => values.get(key) ?? null,
    write: (key, value) => { values.set(key, value); },
    remove: (key) => { values.delete(key); },
  };
  expect(readCompactDrops(storage)).toBe(false);
  writeCompactDrops(storage, true);
  expect(values.get('ro-survivors:battle-compact-drops')).toBe('1');
  expect(readCompactDrops(storage)).toBe(true);
  writeCompactDrops(storage, false);
  expect(values.get('ro-survivors:battle-compact-drops')).toBe('0');
  expect(readCompactDrops(storage)).toBe(false);
});
