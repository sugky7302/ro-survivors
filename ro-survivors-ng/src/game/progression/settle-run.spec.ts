import { describe, expect, it } from 'vitest';
import { normalizeAccountStash, type AccountStash } from '../inventory/account-stash';
import { settleRunLoot } from './settle-run';
import type { RunLootInput } from './settle-run.types';

const base: AccountStash = normalizeAccountStash();
let uidCounter = 0;
const options = {
  slotsOf: (id: number) => (id >= 1000 ? 2 : 0),
  isGemJewel: (key: string) => key === 'ruby',
  makeUid: () => `uid${++uidCounter}`,
};

/** 建立沒有掉落的基準輸入。 */
function empty(): RunLootInput {
  return { lootGear: [], lootCards: [], lootJewels: [], runBalls: [], lootEggs: [] };
}

describe('settleRunLoot', () => {
  it('空掉落不改變倉庫、無寵物蛋', () => {
    const result = settleRunLoot(base, empty(), options);
    expect(result.stash).toEqual(base);
    expect(result.petEggs).toEqual([]);
  });

  it('裝備以 Lh 形狀加入 inventory（插槽 + isNew）', () => {
    const result = settleRunLoot(base, { ...empty(), lootGear: [{ id: 1001 }] }, options);
    const inv = (result.stash as AccountStash).inventory;
    expect(inv).toHaveLength(1);
    expect(inv[0].itemId).toBe(1001);
    expect(inv[0].cards).toHaveLength(2);
    expect(inv[0].cards.every((c) => c === null)).toBe(true);
    expect(inv[0].isNew).toBe(true);
    expect(inv[0].uid).toMatch(/^uid/);
  });

  it('卡片計數正確', () => {
    const result = settleRunLoot(base, { ...empty(), lootCards: [4001, 4001, 4002] }, options);
    expect((result.stash as AccountStash).cards[4001]).toBe(2);
    expect((result.stash as AccountStash).cards[4002]).toBe(1);
  });

  it('寶石僅 gem 色、節慶球僅 0/1/2 並寫入物品 ID', () => {
    const result = settleRunLoot(base, { ...empty(), lootJewels: ['ruby', 'sapphire'], runBalls: [0, 1, 5] }, options);
    expect((result.stash as AccountStash).jewels?.['ruby']).toBe(1);
    expect((result.stash as AccountStash).jewels?.['sapphire']).toBeUndefined();
    // 原作 `Fc=[25761,25764,25759]`：以物品 ID 寫入，不以球的索引寫入。
    expect((result.stash as AccountStash).materials[25761]).toBe(1);
    expect((result.stash as AccountStash).materials[25764]).toBe(1);
    expect((result.stash as AccountStash).materials[0]).toBeUndefined();
    expect(Object.keys((result.stash as AccountStash).materials)).toHaveLength(2);
  });

  it('寵物蛋交給寵物系統（不回 materials）', () => {
    const result = settleRunLoot(base, { ...empty(), lootEggs: [9001] }, options);
    expect(result.petEggs).toEqual([9001]);
    expect((result.stash as AccountStash).materials[9001]).toBeUndefined();
  });
});
