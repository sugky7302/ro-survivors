/**
 * 珠寶匠純規則（單機本地化 3 大流程：鑲嵌／移除、批次拆解、指定顏色與目標打造）。
 * 對齊原作 main-B5fPZH1M.js：saveLocalJewelSocket、breakJewels (Ul)、craftJewel (Tr=100, Ar=1000, A5)。
 */

import { zenyToKafra, type AccountStash, type EquipmentReference, type GearInstance } from '@entities/account-stash';
import { canCardFitGearSlot, getCardById, getExpandedCardById } from '@entities/card';
import type { Character } from '@entities/character';
import type { JobId } from '@entities/job';
import { getJobLineage } from '@entities/talent';
import {
  FORGE_SOCKET_REMOVAL_COST, ForgeSocketKind, isRuneId, quoteForgeSocket, forgeSocketContents, forgeSocketQuality, getEquipmentById, readForgeState,
} from '@entities/item';
import {
  JEWEL_CRAFT_DUST_COST,
  JEWEL_CRAFT_KAFRA_COST,
  breakJewels,
  canSocketJewelInSlot,
  formatJewelKey,
  getJewelSocketCount,
  getJewelRequiredJob,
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
  if (!gear || gear.forge !== undefined || !isJewelSocketableGear(gear)) {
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

/** 鑲嵌與拆卸都使用同一個孔位識別。序號從零開始。 */
export interface ForgeSocketAddress {
  readonly kind: ForgeSocketKind;
  readonly index: number;
}

/** 確認拆卸時也核對玩家原先看到的鑲嵌物。 */
export interface ForgeSocketRemoval extends ForgeSocketAddress {
  readonly value: number | string;
}

/** 檢查新制裝備是否已鑑定、完成選詞且目前角色有權調整。 */
export function canManageForgeSockets(
  gear: GearInstance, characterId: string, others: readonly EquipmentReference[] = [],
): boolean {
  return forgeSocketQuality(gear) !== undefined && (!gear.owner || gear.owner === characterId) &&
    !others.some(({ id, equipped }) => id !== characterId && Object.values(equipped).includes(gear.uid));
}

/** 檢查孔位與卡片部位或寶石職業。此階段可保存既有符文孔序。 */
export function canInsertForgeSocket(
  gear: GearInstance, address: ForgeSocketAddress, value: number | string, job: JobId,
): boolean {
  const slot = getEquipmentById(gear.itemId)?.slot;
  if (!slot || forgeSocketQuality(gear) === undefined ||
      forgeSocketContents(gear, address.kind)[address.index] !== null) return false;
  if (address.kind === ForgeSocketKind.Card && typeof value === 'number') {
    const card = getCardById(value) ?? getExpandedCardById(value);
    return !!card && canCardFitGearSlot(card, slot);
  }
  if (address.kind === ForgeSocketKind.Rune) {
    const limit = quoteForgeSocket(gear, ForgeSocketKind.Rune)?.limit ?? 0;
    return address.index < limit && isRuneId(value);
  }
  if (address.kind !== ForgeSocketKind.Jewel || typeof value !== 'string') return false;
  const jewel = parseJewelKey(value);
  if (!jewel || !canSocketJewelInSlot(jewel.color, slot)) return false;
  const requiredJob = getJewelRequiredJob(jewel);
  return !requiredJob || getJobLineage(job).includes(requiredJob);
}

/** 以同一個庫存結果消耗一件鑲嵌物並填入空孔。 */
export function insertForgeSocket(
  stash: AccountStash, gear: GearInstance, address: ForgeSocketAddress,
  value: number | string, character: Pick<Character, 'id' | 'job' | 'promotion'>,
  others: readonly EquipmentReference[] = [],
): AccountStash | undefined {
  if (!stash.inventory.includes(gear) || !canManageForgeSockets(gear, character.id, others) ||
      !canInsertForgeSocket(gear, address, value, character.promotion ?? character.job)) return undefined;
  if (address.kind === ForgeSocketKind.Rune && isRuneId(value)) {
    const runes = { ...stash.runes };
    const count = runes[value] ?? 0;
    if (count <= 0) return undefined;
    if (count === 1) delete runes[value];
    else runes[value] = count - 1;
    const slots = [...(gear.runes ?? [])];
    slots[address.index] = value;
    return { ...stash, runes, inventory: stash.inventory.map((entry) => entry === gear ? { ...gear, runes: slots } : entry) };
  }
  const cards = { ...stash.cards };
  const jewels = { ...stash.jewels };
  const nextCards = [...gear.cards];
  const nextJewels = [...(gear.jewels ?? [])];
  if (address.kind === ForgeSocketKind.Card && typeof value === 'number') {
    const count = cards[value] ?? 0;
    if (count <= 0) return undefined;
    if (count === 1) delete cards[value];
    else cards[value] = count - 1;
    nextCards[address.index] = value;
  } else if (address.kind === ForgeSocketKind.Jewel && typeof value === 'string') {
    const count = jewels[value] ?? 0;
    if (count <= 0) return undefined;
    if (count === 1) delete jewels[value];
    else jewels[value] = count - 1;
    nextJewels[address.index] = value;
  }
  const next = { ...gear, cards: nextCards, jewels: nextJewels };
  return { ...stash, cards, jewels, inventory: stash.inventory.map((entry) => entry === gear ? next : entry) };
}

/** 加總已選孔位的退回庫存費用。 */
export function forgeSocketRemovalCost(selection: readonly ForgeSocketAddress[]): number {
  return zenyToKafra(selection.reduce((cost, entry) => cost + FORGE_SOCKET_REMOVAL_COST[entry.kind], 0));
}

/** 驗證整批後一次扣費與退庫。某孔有異動時，整批維持原狀。 */
export function removeForgeSockets(
  stash: AccountStash, gear: GearInstance, selection: readonly ForgeSocketRemoval[],
  characterId: string, others: readonly EquipmentReference[] = [],
): AccountStash | undefined {
  if (!stash.inventory.includes(gear) || !canManageForgeSockets(gear, characterId, others) || selection.length === 0) return undefined;
  const cost = forgeSocketRemovalCost(selection);
  if (stash.kafra < cost || new Set(selection.map(({ kind, index }) => `${kind}:${index}`)).size !== selection.length ||
      selection.some(({ kind, index, value }) => forgeSocketContents(gear, kind)[index] !== value)) return undefined;

  const cards = { ...stash.cards };
  const jewels = { ...stash.jewels };
  const runes = { ...stash.runes };
  const nextCards = [...gear.cards];
  const nextJewels = [...(gear.jewels ?? [])];
  const nextRunes = [...(gear.runes ?? [])];
  for (const { kind, index, value } of selection) {
    if (kind === ForgeSocketKind.Card && typeof value === 'number') {
      nextCards[index] = null;
      cards[value] = (cards[value] ?? 0) + 1;
    } else if (kind === ForgeSocketKind.Jewel && typeof value === 'string') {
      nextJewels[index] = null;
      jewels[value] = (jewels[value] ?? 0) + 1;
    } else if (kind === ForgeSocketKind.Rune && typeof value === 'string') {
      nextRunes[index] = null;
      const count = Object.hasOwn(runes, value) ? runes[value]! : 0;
      Object.defineProperty(runes, value, { value: count + 1, writable: true, enumerable: true, configurable: true });
    }
  }
  const next = { ...gear, cards: nextCards, jewels: nextJewels, ...(gear.runes && { runes: nextRunes }) };
  return {
    ...stash, cards, jewels, ...(selection.some(({ kind }) => kind === ForgeSocketKind.Rune) && { runes }),
    kafra: stash.kafra - cost, inventory: stash.inventory.map((entry) => entry === gear ? next : entry),
  };
}
