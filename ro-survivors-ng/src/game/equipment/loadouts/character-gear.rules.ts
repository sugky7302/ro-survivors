import { canCardFitGearSlot, getCardById, stripAllCards } from '../../cards/card.rules';
import type { Character } from '../../characters/character.types';
import { characterStatSummary } from '../../characters/stats/battle-stat-projection';
import {
  canEquipInSlot, getEffectiveItemTier, getEquipmentById, isTwoHandedWeapon,
} from '../equipment.rules';
import {
  previewForgeConversion, confirmForgeConversion, type ForgeConversionPreview,
} from '../forge-conversion.rules';
import { readForgeState } from '../forge.rules';
import { canJobEquipItem } from './job-equipment';
import { getRefineKind, getRefineSellRefund } from '../refine.rules';
import { computeCharacterGearScore } from '../stats/gear-score';
import {
  removeGearSafely, type AccountStash, type EquipmentReference, type GearInstance,
} from '../../inventory/account-stash';
import { EquipmentSlotId, GearSlotKind } from '../../items/item-identifiers';
import { getJewelSocketCount } from '../../jewels/jewel.rules';
import { listStages } from '../../stages/stage.rules';

/** 供裝備比較與狀態分頁讀取相同的開局數值。 */
export function computeDerivedCombatStats(character: Character, stash: AccountStash) {
  return computeCharacterStats(character, stash).derived;
}

/** 只預覽角色與倉庫中的配裝，排除局內卡片、寵物與塔樓加成。 */
export function computeCharacterStats(character: Character, stash: AccountStash) {
  return characterStatSummary({ character, stash });
}

/** 找出裝備若已被同帳號其他角色穿戴時的角色名稱 */
export function findOtherHolderName(
  uid: string,
  characterId: string,
  otherCharacters: readonly {
    readonly id: string;
    readonly name: string;
    readonly equipped: Readonly<Record<string, string>>;
  }[],
): string | null {
  const holder = otherCharacters.find(
    (c) => c.id !== characterId && Object.values(c.equipped).includes(uid),
  );
  return holder?.name ?? null;
}

/**
 * 穿戴指定裝備（純函式不可變）：
 * - 自動檢查欄位、職業、他角佔用。
 * - 雙手武器自動卸除盾牌；穿戴盾牌時若持有雙手武器則自動卸除雙手武器。
 * - 若未指定 slotId 且裝備為飾品，優先填入空的 acc1 / acc2，皆滿則替換 acc1。
 */
export function equipGearItem(
  character: Character,
  stash: AccountStash,
  uid: string,
  targetSlotId?: EquipmentSlotId,
  otherCharacters: readonly {
    readonly id: string;
    readonly name: string;
    readonly equipped: Readonly<Record<string, string>>;
  }[] = [],
): { readonly ok: boolean; readonly character: Character; readonly slotId: EquipmentSlotId | null } {
  const gear = stash.inventory.find((item) => item.uid === uid);
  if (!gear || readForgeState(gear)?.pending) return { ok: false, character, slotId: null };
  if (gear.owner && gear.owner !== character.id) return { ok: false, character, slotId: null };
  if (findOtherHolderName(uid, character.id, otherCharacters)) {
    return { ok: false, character, slotId: null };
  }
  const def = getEquipmentById(gear.itemId);
  const job = character.promotion ?? character.job;
  if (!def || !canJobEquipItem(job, gear.itemId)) {
    return { ok: false, character, slotId: null };
  }

  let resolvedSlot: EquipmentSlotId | null = targetSlotId ?? null;
  if (!resolvedSlot) {
    if (def.slot === GearSlotKind.Acc) {
      resolvedSlot = !character.equipped['acc1']
        ? 'acc1'
        : !character.equipped['acc2']
          ? 'acc2'
          : 'acc1';
    } else {
      resolvedSlot = def.slot as EquipmentSlotId;
    }
  }
  if (!canEquipInSlot(def, resolvedSlot, job)) {
    return { ok: false, character, slotId: null };
  }

  const nextEquipped: Record<string, string> = { ...character.equipped };
  // 若該件裝備已穿在另一飾品槽，先自原槽移除
  for (const [k, v] of Object.entries(nextEquipped)) {
    if (v === uid) delete nextEquipped[k];
  }

  if (resolvedSlot === EquipmentSlotId.Weapon && isTwoHandedWeapon(def)) {
    delete nextEquipped['shield'];
  } else if (resolvedSlot === EquipmentSlotId.Shield && nextEquipped['weapon']) {
    const wep = stash.inventory.find((item) => item.uid === nextEquipped['weapon']);
    if (wep && isTwoHandedWeapon(getEquipmentById(wep.itemId))) {
      delete nextEquipped['weapon'];
    }
  }

  nextEquipped[resolvedSlot] = uid;
  return {
    ok: true,
    character: { ...character, equipped: nextEquipped },
    slotId: resolvedSlot,
  };
}

/** 卸除單一裝備欄位 */
export function unequipGearSlot(character: Character, slotId: EquipmentSlotId): Character {
  if (!character.equipped[slotId]) return character;
  const next = { ...character.equipped };
  delete next[slotId];
  return { ...character, equipped: next };
}

/** 一鍵卸除角色全部已穿戴裝備 */
export function stripAllEquippedGear(character: Character): Character {
  if (Object.keys(character.equipped).length === 0) return character;
  return { ...character, equipped: {} };
}

/** 原作 cp-strip-all / fy。依穿戴 UID 拔卡，未穿戴裝備保留原狀。 */
export function stripEquippedCards(character: Character, stash: AccountStash): AccountStash {
  const equipped = new Set(Object.values(character.equipped));
  let cards = stash.cards;
  const inventory = stash.inventory.map((gear) => {
    if (!equipped.has(gear.uid) || gear.forge !== undefined) return gear;
    const stripped = stripAllCards(gear.cards, cards);
    if (!stripped.removedCount) return gear;
    cards = stripped.stock;
    return { ...gear, cards: stripped.slots };
  });
  return cards === stash.cards ? stash : { ...stash, inventory, cards };
}

/** 原作 pI。只填入空插槽，多餘的卡片留在舊裝備。 */
export function moveEquippedCards(stash: AccountStash, fromUid: string, toUid: string): AccountStash {
  if (fromUid === toUid) return stash;
  const from = stash.inventory.find(({ uid }) => uid === fromUid);
  const to = stash.inventory.find(({ uid }) => uid === toUid);
  const slot = to && getEquipmentById(to.itemId)?.slot;
  if (!from || !to || !slot || from.forge !== undefined || to.forge !== undefined) return stash;
  const toCards = [...to.cards];
  let moved = false;
  const fromCards = from.cards.map((id) => {
    const openSlot = toCards.indexOf(null);
    const card = id && getCardById(id);
    if (openSlot < 0 || !card || !canCardFitGearSlot(card, slot)) return id;
    toCards[openSlot] = id;
    moved = true;
    return null;
  });
  if (!moved) return stash;
  const inventory = stash.inventory.map((gear) => {
    if (gear === from) return { ...gear, cards: fromCards };
    if (gear === to) return { ...gear, cards: toCards };
    return gear;
  });
  return { ...stash, inventory };
}

/** 只移除指定角色尚未查看的裝備標記。 */
export function markEquipmentRead(stash: AccountStash, uid: string, characterId: string): AccountStash {
  const gear = stash.inventory.find((entry) => entry.uid === uid);
  if (!gear?.isNew || (gear.owner && gear.owner !== characterId)) return stash;
  const { isNew: _isNew, ...readGear } = gear;
  return { ...stash, inventory: stash.inventory.map((entry) => entry === gear ? readGear : entry) };
}

/** 計算裝備販售可得卡普拉點數（基礎價 + 精煉礦石折半返還） */
export function computeGearSellPrice(gear: GearInstance): number {
  const def = getEquipmentById(gear.itemId);
  if (!def || def.starter) return 0;
  const tier = getEffectiveItemTier(gear, 1);
  const quality = gear.quality ?? 0;
  const basePrice = Math.round(10 * tier * (1 + quality * 0.75));
  const kind = getRefineKind(def);
  const refineRefund = kind && gear.refine ? getRefineSellRefund(kind, gear.refine) : 0;
  return basePrice + refineRefund;
}

/** 販賣可出售的裝備，退回卡片。等待升階選詞時保留裝備與配件。 */
export function sellGearItem(
  character: Character,
  stash: AccountStash,
  uid: string,
  allCharacters: readonly EquipmentReference[] = [],
): { readonly ok: boolean; readonly character: Character; readonly stash: AccountStash; readonly gained: number } {
  const gear = stash.inventory.find((item) => item.uid === uid);
  if (!gear || readForgeState(gear)?.pending) return { ok: false, character, stash, gained: 0 };
  const def = getEquipmentById(gear.itemId);
  if (def?.starter) return { ok: false, character, stash, gained: 0 };

  const refs: EquipmentReference[] = allCharacters.length
    ? [...allCharacters]
    : [{ id: character.id, equipped: character.equipped }];
  if (!refs.some((r) => r.id === character.id)) {
    refs.push({ id: character.id, equipped: character.equipped });
  }

  const removal = removeGearSafely(stash, uid, character.id, refs);
  if (!removal.ok) return { ok: false, character, stash, gained: 0 };

  const gained = computeGearSellPrice(gear);
  const updatedRef = removal.equipment.find((e) => e.id === character.id);
  return {
    ok: true,
    character: updatedRef ? { ...character, equipped: updatedRef.equipped } : character,
    stash: { ...removal.stash, kafra: removal.stash.kafra + gained },
    gained,
  };
}

/** 檢查角色可用背包中是否存在新獲得（isNew）裝備（控制 equip / inv 頁籤 has-new 紅點） */
export function hasNewEquipmentForCharacter(character: Character, stash: AccountStash): boolean {
  return stash.inventory.some(
    (gear) =>
      gear.isNew === true &&
      (!gear.owner || gear.owner === character.id) &&
      canJobEquipItem(character.job, gear.itemId),
  );
}

/** 清除角色可見裝備上的 isNew 旗標 */
export function clearNewEquipmentFlags(stash: AccountStash, characterId: string): AccountStash {
  if (!stash.inventory.some((g) => g.isNew && (!g.owner || g.owner === characterId))) {
    return stash;
  }
  return {
    ...stash,
    inventory: stash.inventory.map((g) =>
      g.isNew && (!g.owner || g.owner === characterId) ? { ...g, isNew: false } : g,
    ),
  };
}

/** 預覽既有孔位與可保留的詞條。 */
export function characterForgePreview(gear: GearInstance): ForgeConversionPreview | undefined {
  if (gear.baseProgress) return undefined;
  return previewForgeConversion(gear, getJewelSocketCount(gear.tier, gear.quality));
}

/** 確認轉換前重新檢查實例，並在同一筆更新返還鑲嵌物與保存入場資格。 */
export function convertCharacterGear(
  character: Character,
  stash: AccountStash,
  expected: GearInstance,
  keep: ReadonlySet<number>,
  rng: () => number = Math.random,
): { readonly character: Character; readonly stash: AccountStash } | undefined {
  const gear = stash.inventory.find((entry) => entry.uid === expected.uid);
  if (!gear || JSON.stringify(gear) !== JSON.stringify(expected)) return undefined;
  const preview = characterForgePreview(gear);
  if (!preview) return undefined;
  const converted = confirmForgeConversion(gear, preview, keep, rng);
  if (!converted) return undefined;
  const cards = { ...stash.cards };
  const jewels = { ...stash.jewels };
  for (const id of preview.returnedCards) cards[id] = (cards[id] ?? 0) + 1;
  for (const id of preview.returnedJewels) jewels[id] = (jewels[id] ?? 0) + 1;
  const gs = computeCharacterGearScore(character, stash);
  const worn = Object.values(character.equipped).includes(gear.uid);
  const eligible = worn
    ? [...new Set([
        ...(Array.isArray(character.forgeStageEligibility) ? character.forgeStageEligibility : []),
        ...listStages(true).filter((stage) => stage.gsMin > 0 && stage.gsMin <= gs).map((stage) => stage.id),
      ])]
    : character.forgeStageEligibility;
  return {
    character: eligible ? { ...character, forgeStageEligibility: eligible } : character,
    stash: { ...stash, cards, jewels, inventory: stash.inventory.map((entry) => entry.uid === gear.uid ? converted : entry) },
  };
}
