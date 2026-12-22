import type { StoragePort } from '@web/adapters/storage';
import { describe, expect, it } from 'vitest';
import { hasUnreadMail, LETTER_IDS, MAIL_STORAGE_KEY, markMailRead, readMailIds } from './mail';

/** 記憶體儲存。 */
function memory(initial?: string): StoragePort {
  const data = new Map(initial === undefined ? [] : [[MAIL_STORAGE_KEY, initial]]);
  return {
    keys: () => [...data.keys()], read: key => data.get(key) ?? null,
    write: (key, value) => void data.set(key, value), remove: key => void data.delete(key),
  };
}

describe('郵差已讀狀態', () => {
  it('讀完全部信件後不再提示', () => {
    const storage = memory();
    expect(hasUnreadMail(storage)).toBe(true);
    let read = readMailIds(storage);
    for (const id of LETTER_IDS) read = markMailRead(storage, read, id);
    expect(hasUnreadMail(storage)).toBe(false);
  });

  it('毀損資料視為未讀', () => {
    expect(readMailIds(memory('{'))).toEqual(new Set());
    expect(readMailIds(memory('{"a":1}'))).toEqual(new Set());
  });

  it('寫入失敗時本次仍視為已讀', () => {
    const storage = { ...memory(), write: () => { throw new Error('full'); } };
    expect(markMailRead(storage, new Set(), 'welcome').has('welcome')).toBe(true);
  });
});
