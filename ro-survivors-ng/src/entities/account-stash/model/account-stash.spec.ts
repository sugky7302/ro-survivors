import { describe, expect, it } from 'vitest';

import {
  ACCOUNT_STASH_STORAGE_KEY, readAccountStash, filterAndSortInventory, isAccountStashV1, migrateLegacyStash, normalizeAccountStash, removeCharacterGear, removeGearSafely,
  setItemProtection,
} from '../index';
import type { GearInstance, InventoryFilterState } from '../index';

const starter: GearInstance = { uid: 'starter', itemId: 1101, cards: [], quality: 4 };
const reward: GearInstance = { uid: 'reward', itemId: 2270, cards: [4001, null, 4001], isNew: true };
const filter: InventoryFilterState = {
  category: 'all', sortBy: 'gs', onlyForCurrentJob: false, onlyNew: false, tier: null,
};

describe('帳號倉庫規則', () => {
  it('驗證 v1 倉庫並保留舊裝備的歸屬', () => {
    const stash = migrateLegacyStash([
      { id: 'char-1', inventory: [starter], cards: { 4001: 2 } },
      { id: 'char-2', inventory: [reward], cards: { 4001: 4 } },
    ]);
    expect(isAccountStashV1(stash)).toBe(true);
    expect(isAccountStashV1({ ...stash, dust: -1 })).toBe(false);
    expect(isAccountStashV1({ inventory: [{ ...reward, cards: ['4001'] }] })).toBe(false);
    expect(stash.inventory).toEqual([{ ...starter, owner: 'char-1' }, reward]);
    expect(stash.cards).toEqual({ 4001: 6 });
    expect(removeCharacterGear(stash, 'char-1').inventory).toEqual([reward]);
    expect(starter.owner).toBeUndefined();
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

  it('按物品歸屬、部位、新品、職業和階級篩選', () => {
    const stash = normalizeAccountStash({ inventory: [{ ...starter, owner: 'char-1' }, reward] });
    const describe = (gear: GearInstance) => gear === reward
      ? { slot: 'head_low', tier: 2, score: 90, usable: true }
      : { slot: 'weapon', tier: 1, score: 20, usable: false };
    const query = (change: Partial<InventoryFilterState> = {}, characterId = 'char-1') =>
      filterAndSortInventory(stash, characterId, { ...filter, ...change }, describe).items;
    expect(query().map((item) => 'uid' in item && item.uid)).toEqual(['reward', 'starter']);
    expect(query({ sortBy: 'quality' }).map((item) => 'uid' in item && item.uid)).toEqual(['starter', 'reward']);
    expect(query({ sortBy: 'tier' })[0]).toBe(reward);
    expect(query({ sortBy: 'new' })[0]).toBe(reward);
    expect(query({ category: 'head', onlyForCurrentJob: true, onlyNew: true, tier: 2 })).toEqual([reward]);
    expect(query({ category: 'weapon', onlyForCurrentJob: true })).toEqual([]);
    expect(query({}, 'char-2')).toEqual([reward]);
  });

  it('依 bundle 順序顯示礦石與節慶碎片', () => {
    const stash = normalizeAccountStash({ materials: { 6481: 2, 984: 3, 500: 10, 1010: 1 } });
    const result = filterAndSortInventory(stash, 'char-1', { ...filter, category: 'mats' }, () => undefined);
    expect(result).toEqual({ kind: 'materials', items: [
      { itemId: 1010, count: 1 }, { itemId: 984, count: 3 }, { itemId: 6481, count: 2 },
    ] });
  });

  it('保護他人裝備，移除自己的裝備時退回卡片並清除引用', () => {
    const stash = normalizeAccountStash({ inventory: [reward], cards: { 4001: 2 } });
    expect(removeGearSafely(setItemProtection(stash, 'reward', true), 'reward', 'char-1', []))
      .toEqual({ ok: false, reason: 'protected' });
    expect(removeGearSafely(stash, 'reward', 'char-1', [{ id: 'char-2', equipped: { head_low: 'reward' } }]))
      .toEqual({ ok: false, reason: 'equipped-by-other' });
    expect(removeGearSafely(stash, 'reward', 'char-1', [{ id: 'char-1', equipped: { head_low: 'reward' } }]))
      .toEqual({ ok: true, stash: { ...stash, inventory: [], cards: { 4001: 4 } },
        equipment: [{ id: 'char-1', equipped: {} }] });
    expect(stash.cards).toEqual({ 4001: 2 });
  });
});
