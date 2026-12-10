import { describe, expect, it, vi } from 'vitest';
import { createBrowserStorage } from '@shared/lib/storage';
import { ACCOUNT_STASH_STORAGE_KEY } from '../model/account-stash';
import { zenyToKafra } from '../model/zeny-to-kafra';
import { readAccountStash, takeLegacyZenyNotice } from './read-account-stash';

describe('舊版 Zeny 轉換', () => {
  it.each([[0, 0], [1, 1], [8, 1], [9, 2], [98, 13], [400, 50], [NaN, 0], [-3, 0]])(
    '以 8 比 1 換算 %d Zeny 為 %d 點', (zeny, kafra) => expect(zenyToKafra(zeny)).toBe(kafra),
  );

  it('一次寫入點數並移除舊餘額，重讀或提示都不再入帳', () => {
    const storage = createBrowserStorage(() => sessionStorage);
    storage.write(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify({ kafra: 915, zeny: 64, materials: { 984: 3 } }));
    expect(readAccountStash(storage)).toMatchObject({ kafra: 923, materials: { 984: 3 } });
    const saved = storage.read(ACCOUNT_STASH_STORAGE_KEY)!;
    expect(JSON.parse(saved)).not.toHaveProperty('zeny');
    expect(readAccountStash(storage).kafra).toBe(923);
    expect(storage.read(ACCOUNT_STASH_STORAGE_KEY)).toBe(saved);
    expect(takeLegacyZenyNotice(storage)).toEqual({ zeny: 64, kafra: 8 });
    expect(takeLegacyZenyNotice(storage)).toBeUndefined();
    expect(readAccountStash(storage).kafra).toBe(923);
  });

  it('寫入失敗時保留舊餘額。下次進入可再轉換並提示', () => {
    const storage = createBrowserStorage(() => sessionStorage);
    const original = JSON.stringify({ kafra: 100, zeny: 98 });
    storage.write(ACCOUNT_STASH_STORAGE_KEY, original);
    const write = vi.spyOn(storage, 'write').mockImplementationOnce(() => { throw new Error('儲存失敗'); });
    expect(() => takeLegacyZenyNotice(storage)).toThrow('儲存失敗');
    expect(storage.read(ACCOUNT_STASH_STORAGE_KEY)).toBe(original);
    expect(takeLegacyZenyNotice(storage)).toEqual({ zeny: 98, kafra: 13 });
    expect(JSON.parse(storage.read(ACCOUNT_STASH_STORAGE_KEY)!)).toEqual({ kafra: 113 });
    expect(write).toHaveBeenCalledTimes(2);
  });
});
