/**
 * 珠寶匠純規則（單機本地化 3 大流程：鑲嵌／移除、批次拆解、指定顏色與目標打造）。
 * 對齊原作 main-B5fPZH1M.js：saveLocalJewelSocket、breakJewels (Ul)、craftJewel (Tr=100, Ar=1000, A5)。
 */

import type { AccountStash, GearInstance } from '@entities/account-stash';
import { getEquipmentById, readForgeState } from '@entities/item';
import {
  JEWEL_CRAFT_DUST_COST,
  JEWEL_CRAFT_KAFRA_COST,
  breakJewels,
  canSocketJewelInSlot,
  formatJewelKey,
  getJewelSocketCount,
  parseJewelKey,
  rollJewelQuality,
  JewelColor,
  type JewelUtilityKind,
  type ParsedJewel,
} from '@entities/jewel';

/** 取得已開放的寶石孔。新制品質只定義開孔上限。 */
export function jewelSocketCount(gear: GearInstance): number {
  return gear.forge === undefined ? getJewelSocketCount(gear.tier ?? 1, gear.quality ?? 0) : gear.jewels?.length ?? 0;
}

/** 檢查裝備是否擁有至少一個寶石孔且允許鑲嵌。 */
export function isJewelSocketableGear(gear: GearInstance): boolean {
  if (gear.unid || gear.owner || readForgeState(gear)?.pending) return false;
  const def = getEquipmentById(gear.itemId);
  if (!def) return false;
  return jewelSocketCount(gear) > 0;
}

/**
 * 鑲嵌或移除裝備孔位上的寶石（對齊原作 saveLocalJewelSocket）。
 * 覆蓋或移除既有寶石時，原寶石直接破碎銷毀、不返還庫存亦不給粉塵。
 */
export function socketOrRemoveJewelOnGear(
  stash: AccountStash,
  uid: string,
  holeIndex: number,
  jewelKey: string | null,
): { readonly ok: boolean; readonly stash: AccountStash; readonly destroyedOldKey: string | null } {
  const gear = stash.inventory.find((g) => g.uid === uid);
  if (!gear || !isJewelSocketableGear(gear)) {
    return { ok: false, stash, destroyedOldKey: null };
  }
  const def = getEquipmentById(gear.itemId);
  if (!def) return { ok: false, stash, destroyedOldKey: null };

  const sockets = jewelSocketCount(gear);
  if (!Number.isInteger(holeIndex) || holeIndex < 0 || holeIndex >= sockets) {
    return { ok: false, stash, destroyedOldKey: null };
  }

  const currentJewels = Array.from(
    { length: sockets },
    (_, idx) => ((gear.jewels?.[idx] as string | null | undefined) ?? null),
  );
  const previous = currentJewels[holeIndex] ?? null;

  const stock: Record<string, number> = { ...(stash.jewels ?? {}) };
  if (jewelKey === null) {
    if (!previous) return { ok: false, stash, destroyedOldKey: null };
  } else {
    const parsed = parseJewelKey(jewelKey);
    if (!parsed || !canSocketJewelInSlot(parsed.color, def.slot)) {
      return { ok: false, stash, destroyedOldKey: null };
    }
    if ((stock[jewelKey] ?? 0) <= 0) {
      return { ok: false, stash, destroyedOldKey: null };
    }
    const left = (stock[jewelKey] ?? 0) - 1;
    if (left > 0) stock[jewelKey] = left;
    else delete stock[jewelKey];
  }

  currentJewels[holeIndex] = jewelKey;
  const nextStash: AccountStash = {
    ...stash,
    jewels: stock,
    inventory: stash.inventory.map((g) => (g.uid === uid ? { ...g, jewels: currentJewels } : g)),
  };
  return { ok: true, stash: nextStash, destroyedOldKey: previous };
}

/** 批次拆解已選寶石並將獲得粉塵記入 stash.dust */
export function breakJewelsInStash(
  stash: AccountStash,
  selection: Readonly<Record<string, number>>,
): { readonly ok: boolean; readonly dustGained: number; readonly brokenCount: number; readonly stash: AccountStash } {
  const res = breakJewels(stash.jewels ?? {}, selection);
  if (res.brokenCount <= 0) {
    return { ok: false, dustGained: 0, brokenCount: 0, stash };
  }
  return {
    ok: true,
    dustGained: res.dustGained,
    brokenCount: res.brokenCount,
    stash: {
      ...stash,
      jewels: res.stock,
      dust: (stash.dust ?? 0) + res.dustGained,
    },
  };
}

/**
 * 依玩家指定顏色、屬性／技能（與黃寶石機能）打造 1 顆寶石。
 * 消耗 100 Gem Dust + 1,000 卡普拉點數，品質依 A5 機率表抽出。
 */
export function craftTargetedJewelInStash(
  stash: AccountStash,
  color: JewelColor,
  what: string,
  util?: JewelUtilityKind,
  rng: () => number = Math.random,
): {
  readonly ok: boolean;
  readonly reason?: 'insufficient_dust' | 'insufficient_kafra' | 'invalid_recipe';
  readonly jewelKey: string | null;
  readonly parsed: ParsedJewel | null;
  readonly stash: AccountStash;
} {
  const dust = stash.dust ?? 0;
  if (dust < JEWEL_CRAFT_DUST_COST) {
    return { ok: false, reason: 'insufficient_dust', jewelKey: null, parsed: null, stash };
  }
  if (stash.kafra < JEWEL_CRAFT_KAFRA_COST) {
    return { ok: false, reason: 'insufficient_kafra', jewelKey: null, parsed: null, stash };
  }

  const quality = rollJewelQuality(rng);
  const candidateKey = formatJewelKey(
    color === JewelColor.Citrine && util ? { color, what, util, quality } : { color, what, quality },
  );
  const parsed = parseJewelKey(candidateKey);
  if (!parsed) {
    return { ok: false, reason: 'invalid_recipe', jewelKey: null, parsed: null, stash };
  }

  const nextJewels: Record<string, number> = { ...(stash.jewels ?? {}) };
  nextJewels[candidateKey] = (nextJewels[candidateKey] ?? 0) + 1;

  return {
    ok: true,
    jewelKey: candidateKey,
    parsed,
    stash: {
      ...stash,
      dust: dust - JEWEL_CRAFT_DUST_COST,
      kafra: stash.kafra - JEWEL_CRAFT_KAFRA_COST,
      jewels: nextJewels,
    },
  };
}
