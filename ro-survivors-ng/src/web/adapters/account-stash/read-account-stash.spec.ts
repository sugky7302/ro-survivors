import { describe, expect, it, vi } from 'vitest';
import { createBrowserStorage } from '@web/adapters/storage';
import {
  ACCOUNT_STASH_STORAGE_KEY, migrateLegacyStash, normalizeAccountStash, type GearInstance,
} from '@game/inventory';
import { readAccountStash, takeLegacyZenyNotice } from './read-account-stash';

describe('舊版 Zeny 轉換', () => {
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

describe('舊精煉品質遷移', () => {
  it('同一筆倉庫保存已兌現品質和粉塵，已支付候選也能照常結算', () => {
    const storage = createBrowserStorage(() => sessionStorage);
    const pending = {
      level: 4, choices: ['agi', 'int', 'dex'].map((stat) => ({ stat, tierRoll: 0.2, valueRoll: 0.2 })),
    };
    const old = {
      uid: 'shield', itemId: 2104, quality: 1, cards: [4001], refine: 4,
      affixes: [{ stat: 'str', value: 2 }],
      forge: { version: 1, startQuality: 0, failures: 0, rolls: [{ stat: 'str', tierRoll: 0.2, valueRoll: 0.2 }], pending },
    };
    const initialStock = JSON.stringify({ inventory: [old], forgeDust: 2, kafra: 8 });
    storage.write(ACCOUNT_STASH_STORAGE_KEY, initialStock);
    const write = vi.spyOn(storage, 'write').mockImplementationOnce(() => { throw new Error('儲存失敗'); });
    expect(() => readAccountStash(storage)).toThrow('儲存失敗');
    expect(storage.read(ACCOUNT_STASH_STORAGE_KEY)).toBe(initialStock);

    const first = readAccountStash(storage);
    const migrated = first.inventory[0]!;
    expect(first).toMatchObject({ forgeDust: 3, kafra: 8 });
    expect(migrated).toMatchObject({ quality: old.quality, refine: 4, cards: old.cards, affixes: old.affixes });
    expect(migrated.forge).toMatchObject({ refineQuality: old.quality, pending });
    expect(readAccountStash(storage)).toMatchObject({ forgeDust: 3 });
    expect(write).toHaveBeenCalledTimes(2);
  });
});

describe('讀取舊裝備', () => {
  it('卡片欄位無效時拒絕遷移，保留舊餘額與原始裝備', () => {
    const raw = JSON.stringify({ zeny: 64, inventory: [{ uid: 'bad', itemId: 1104, cards: ['4001'] }] });
    const storage = { keys: () => [ACCOUNT_STASH_STORAGE_KEY], read: () => raw, write: vi.fn(), remove: vi.fn() };
    expect(() => readAccountStash(storage)).toThrow('帳號倉庫資料無效。');
    expect(() => takeLegacyZenyNotice(storage)).toThrow('帳號倉庫資料無效。');
    expect(storage.write).not.toHaveBeenCalled();
    expect(storage.remove).not.toHaveBeenCalled();
  });

  it('讀檔依階級補正零值，保留品質、詞條順序、技能與合法值', () => {
    const gear: GearInstance = {
      uid: 'zero', itemId: 2250, tier: 2, quality: 4, refine: 3, cards: [4001],
      affixes: [{ stat: 'cd', value: 0 }, { stat: 'vit', value: 2 }, { stat: 'skill', skill: 'firebolt', value: 0 }],
    };
    const raw = JSON.stringify({ inventory: [gear] });
    const stash = readAccountStash({
      keys: () => [ACCOUNT_STASH_STORAGE_KEY],
      read: (key) => key === ACCOUNT_STASH_STORAGE_KEY ? raw : null,
      write: () => { throw new Error('讀檔不可寫入原始備份'); },
      remove: () => {},
    });
    expect(stash.inventory).toEqual([{
      ...gear, affixes: [{ stat: 'cd', value: 0.02 }, { stat: 'vit', value: 2 }, { stat: 'skill', skill: 'firebolt', value: 0.1 }],
    }]);
    expect(normalizeAccountStash(stash).inventory[0]).toBe(stash.inventory[0]);
    expect(migrateLegacyStash([{ id: 'hero', inventory: [gear] }]).inventory).toEqual(stash.inventory);
  });
});

it('只有全新帳號會取得新版倉庫標記，讀取時不先寫入', () => {
  const storage = { keys: () => [], read: () => null, write: vi.fn(), remove: vi.fn() };
  expect(readAccountStash(storage, [])).toMatchObject({ expeditionVersion: 2, inventory: [] });
  expect(readAccountStash(storage, [{ id: 'existing' }]).expeditionVersion).toBeUndefined();
  expect(readAccountStash({ ...storage, read: () => '{}' }).expeditionVersion).toBeUndefined();
  expect(storage.write).not.toHaveBeenCalled();
});
