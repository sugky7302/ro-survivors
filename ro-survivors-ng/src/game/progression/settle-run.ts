/** 純函式：把一局結算的掉落寫入 account-stash。
 *  規則來源：main-B5fPZH1M.js 的 `Rw(a,e)`、`Lh`、`io`、`z_`、`YI`、`SI`。 */
import type { AccountStash, GearInstance } from '../inventory/account-stash';
import type { RunLootInput, SettleRunOptions, SettleRunResult } from './settle-run.types';

/** 原作 `Xl=[0,1,2]` 與 `Fc=[25761,25764,25759]`：球的索引對應寫入 materials 的物品 ID。 */
export const FESTIVAL_BALL_ITEM_IDS: readonly number[] = [25761, 25764, 25759];

/** 合併戰利品並保留原庫存，寵物蛋另交寵物系統。 */
export function settleRunLoot(
  stash: AccountStash,
  input: RunLootInput,
  options: SettleRunOptions,
): SettleRunResult {
  // 原作 `YI(a)` 之後：loot gear → inventory（Lh 形狀 + isNew）。
  const inventory: GearInstance[] = [...stash.inventory];
  for (const gear of input.lootGear) {
    const slots = Math.max(0, options.slotsOf(gear.id));
    const item: GearInstance = {
      uid: options.makeUid(),
      itemId: gear.id,
      cards: Array.from({ length: slots }, () => null),
      ...(gear.quality !== undefined ? { quality: gear.quality } : {}),
      ...(gear.affixes ? { affixes: gear.affixes } : {}),
      ...(gear.affixPoolRules && { affixPoolRules: gear.affixPoolRules }),
      ...(gear.ilvl !== undefined ? { ilvl: gear.ilvl } : {}),
      ...(gear.tier !== undefined ? { tier: gear.tier } : {}),
      ...(gear.src ? { src: gear.src } : {}),
      ...(gear.unid ? { unid: true } : {}),
      isNew: true,
    };
    inventory.push(item);
  }

  // 原作：cards → cards map。
  const cards: Record<number, number> = { ...stash.cards };
  for (const cardId of input.lootCards) cards[cardId] = (cards[cardId] ?? 0) + 1;

  // 原作 `io`：寶石（僅 gem 色）→ jewels；節慶球（僅 0/1/2）以 `Fc` 的物品 ID → materials。
  const jewels: Record<string, number> = { ...(stash.jewels ?? {}) };
  for (const key of input.lootJewels) {
    if (options.isGemJewel(key)) jewels[key] = (jewels[key] ?? 0) + 1;
  }
  const materials: Record<number, number> = { ...stash.materials };
  for (const ball of input.runBalls) {
    const itemId = FESTIVAL_BALL_ITEM_IDS[ball];
    if (itemId !== undefined) materials[itemId] = (materials[itemId] ?? 0) + 1;
  }

  const next: AccountStash = {
    ...stash,
    inventory,
    cards,
    ...(Object.keys(jewels).length ? { jewels } : {}),
    materials,
  };

  // 原作 `z_(a.pet, time, eggs)`：寵物蛋交給寵物集合，不進 materials。
  return { stash: next, petEggs: input.lootEggs };
}
