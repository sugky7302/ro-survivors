/**
 * 鐵匠在本機檢查材料並結算精煉。新制保存候選與保底，舊制沿用爆裝規則。
 */

import { zenyToKafra, type AccountStash, type EquipmentReference, type GearInstance } from '@entities/account-stash';
import type { Character } from '@entities/character';
import {
  MAX_REFINE_LEVEL,
  RUNES,
  type RuneId,
  ForgeSocketKind,
  quoteForgeSocket,
  beginForgeReroll,
  finishForgeReroll,
  forgeRerollCost,
  toggleForgeLock,
  FORGE_REROLL_ORE,
  FORGE_LOCK_COST,
  attemptRefine,
  formatItemDisplayName,
  getEquipmentById,
  getRefineKind,
  getRefineOreId,
  getRefineSuccessRate,
  getSafeRefineLevel,
  type GearAffix,
  type RefineKind,
  type RefineOreId,
  type ForgeState,
  ForgeQuality,
  FORGE_MAX_REFINE,
  FORGE_MILESTONES,
  attemptForge,
  readForgeState,
  forgeChance,
  forgeOre,
  forgeQualityAt,
  forgeStepAt,
  selectForgeAffix,
} from '@entities/item';

/** 顯示下一級成本、風險與已保存的升階選詞。 */
export interface BlacksmithRefinePreview {
  readonly kind: RefineKind;
  readonly currentLevel: number;
  readonly nextLevel: number;
  readonly maxLevel: number;
  readonly safeLevel: number;
  readonly successRate: number;
  readonly oreId: RefineOreId;
  readonly oreOwned: number;
  readonly canBreak: boolean;
  readonly canRefine: boolean;
  readonly forge?: {
    readonly state: ForgeState;
    readonly quality: ForgeQuality;
    readonly milestone?: number;
    readonly milestoneQuality?: ForgeQuality;
    readonly oreCount: number;
    readonly kafra: number;
  };
}

/** 鐵匠操作結果。呼叫端應一次保存指定的角色與庫存。 */
export interface BlacksmithRefineOutcome {
  readonly attempted: boolean;
  readonly success: boolean;
  readonly destroyed: boolean;
  readonly itemName: string;
  readonly previousRefine: number;
  readonly newRefine: number;
  readonly destroyedCards: readonly number[];
  readonly character: Character;
  readonly stash: AccountStash;
}

/** 檢查單件裝備是否允許進入鐵匠精煉清單 */
export function isRefinableGear(gear: GearInstance, characterId: string): boolean {
  if (gear.owner && gear.owner !== characterId) return false;
  if (gear.unid) return false;
  const def = getEquipmentById(gear.itemId);
  return getRefineKind(def) !== null;
}

/** 產生單件裝備的精煉預覽資訊 */
export function getBlacksmithRefinePreview(
  gear: GearInstance,
  stash: AccountStash,
): BlacksmithRefinePreview | null {
  const def = getEquipmentById(gear.itemId);
  const kind = getRefineKind(def);
  if (!kind) return null;
  const currentLevel = gear.refine ?? 0;
  const nextLevel = Math.min(MAX_REFINE_LEVEL, currentLevel + 1);
  const safeLevel = getSafeRefineLevel();
  const state = readForgeState(gear);
  if (state) {
    const target = Math.min(FORGE_MAX_REFINE, currentLevel + 1);
    const step = forgeStepAt(target)!;
    const oreId = forgeOre(step, kind);
    const kafra = zenyToKafra(step.zeny);
    const oreOwned = stash.materials[oreId] ?? 0;
    const quality = forgeQualityAt(state.startQuality, currentLevel);
    const milestone = FORGE_MILESTONES.find((level) => level > currentLevel);
    return {
      kind, currentLevel, nextLevel: target, maxLevel: FORGE_MAX_REFINE, safeLevel,
      successRate: currentLevel === FORGE_MAX_REFINE ? 0 : forgeChance(step, state.failures),
      oreId, oreOwned, canBreak: false,
      canRefine: !state.pending && !state.reroll && currentLevel < FORGE_MAX_REFINE && oreOwned >= step.count && stash.kafra >= kafra,
      forge: {
        state, quality,
        milestone,
        milestoneQuality: milestone === undefined ? undefined : forgeQualityAt(state.startQuality, milestone),
        oreCount: step.count, kafra,
      },
    };
  }
  // 版本未知或資料不完整時保留原實例，避免掉回舊制的爆裝流程。
  if (gear.forge !== undefined) return null;
  const successRate = currentLevel >= MAX_REFINE_LEVEL ? 0 : getRefineSuccessRate(nextLevel);
  const oreId = getRefineOreId(kind, nextLevel);
  const oreOwned = stash.materials[oreId] ?? 0;
  return {
    kind,
    currentLevel,
    nextLevel,
    maxLevel: MAX_REFINE_LEVEL,
    safeLevel,
    successRate,
    oreId,
    oreOwned,
    canBreak: currentLevel < MAX_REFINE_LEVEL && nextLevel > safeLevel,
    canRefine: currentLevel < MAX_REFINE_LEVEL && oreOwned > 0,
  };
}

/**
 * 執行一次本機精煉（純函式不可變）：
 * - 消耗 1 顆對應礦石；
 * - 成功時 `refine + 1`；
 * - 失敗時摧毀裝備與其上已鑲嵌的卡片（不退回 `stash.cards`，對齊原作 `E.cards=E.cards.map(()=>null),J5(t,E.uid)`），並清除穿戴欄位引用。
 */
export function performLocalRefine(
  character: Character,
  stash: AccountStash,
  uid: string,
  otherCharacters: readonly EquipmentReference[] = [],
  rng: () => number = Math.random,
): BlacksmithRefineOutcome {
  const gear = stash.inventory.find((g) => g.uid === uid);
  const noop: BlacksmithRefineOutcome = {
    attempted: false,
    success: false,
    destroyed: false,
    itemName: '',
    previousRefine: 0,
    newRefine: 0,
    destroyedCards: [],
    character,
    stash,
  };
  if (!gear || !isRefinableGear(gear, character.id)) return noop;
  if (otherCharacters.some((c) => c.id !== character.id && Object.values(c.equipped).includes(uid))) {
    return noop;
  }

  const preview = getBlacksmithRefinePreview(gear, stash);
  if (!preview || !preview.canRefine) return noop;

  const itemName = formatItemDisplayName({
    itemId: gear.itemId,
    refine: gear.refine,
    affixes: gear.affixes as readonly GearAffix[] | undefined,
  });

  const nextMaterials: Record<number, number> = { ...stash.materials };
  const remainingOre = (nextMaterials[preview.oreId] ?? 0) - (preview.forge?.oreCount ?? 1);
  if (remainingOre > 0) nextMaterials[preview.oreId] = remainingOre;
  else delete nextMaterials[preview.oreId];

  if (preview.forge) {
    const attempt = attemptForge(gear, rng);
    if (!attempt) return noop;
    return {
      attempted: true,
      success: attempt.success,
      destroyed: false,
      itemName,
      previousRefine: preview.currentLevel,
      newRefine: attempt.gear.refine ?? 0,
      destroyedCards: [],
      character,
      stash: {
        ...stash, materials: nextMaterials, kafra: stash.kafra - preview.forge.kafra,
        inventory: stash.inventory.map((entry) => entry.uid === uid ? attempt.gear : entry),
      },
    };
  }

  const attempt = attemptRefine(
    {
      uid: gear.uid,
      itemId: gear.itemId,
      quality: gear.quality,
      tier: gear.tier,
      ilvl: gear.ilvl,
      refine: gear.refine,
      cards: gear.cards,
      affixes: gear.affixes as readonly GearAffix[] | undefined,
      jewels: gear.jewels as readonly (string | null)[] | undefined,
    },
    rng,
  );

  if (attempt.success) {
    const nextStash: AccountStash = {
      ...stash,
      materials: nextMaterials,
      inventory: stash.inventory.map((g) =>
        g.uid === uid ? { ...g, refine: attempt.toLevel } : g,
      ),
    };
    return {
      attempted: true,
      success: true,
      destroyed: false,
      itemName,
      previousRefine: preview.currentLevel,
      newRefine: attempt.toLevel,
      destroyedCards: [],
      character,
      stash: nextStash,
    };
  }

  // 失敗爆裝：移除裝備、清除穿戴引用，已鑲嵌卡片隨裝備一併銷毀（不退回 stash.cards）
  const destroyedCards: number[] = gear.cards.filter(
    (cardId): cardId is number => cardId !== null && cardId > 0,
  );

  const nextEquipped: Record<string, string> = {};
  for (const [slot, equippedUid] of Object.entries(character.equipped)) {
    if (equippedUid !== uid) nextEquipped[slot] = equippedUid;
  }

  return {
    attempted: true,
    success: false,
    destroyed: true,
    itemName,
    previousRefine: preview.currentLevel,
    newRefine: 0,
    destroyedCards,
    character: { ...character, equipped: nextEquipped },
    stash: {
      ...stash,
      materials: nextMaterials,
      inventory: stash.inventory.filter((g) => g.uid !== uid),
    },
  };
}


/** 採用一次已支付的候選。過期或重複請求不產生新庫存。 */
export function settleForgeAffix(stash: AccountStash, uid: string, level: number, index: number, slot?: number): AccountStash | undefined {
  const gear = stash.inventory.find((entry) => entry.uid === uid);
  const result = gear && selectForgeAffix(gear, level, index, slot);
  if (!result) return undefined;
  return { ...stash, inventory: stash.inventory.map((entry) => entry.uid === uid ? result : entry) };
}

/** 濃縮礦固定由三枚同種一般礦和 50 卡普拉點數 合成。 */
export function forgeOreRecipe(oreId: number): { readonly input: number; readonly count: number; readonly cost: number } | undefined {
  if (oreId === 7620) return { input: 984, count: 3, cost: zenyToKafra(400) };
  if (oreId === 7619) return { input: 985, count: 3, cost: zenyToKafra(400) };
  return undefined;
}

/** 一次保存濃縮礦合成的扣料、扣款和產物。 */
export function craftForgeOre(stash: AccountStash, oreId: number): AccountStash | undefined {
  const recipe = forgeOreRecipe(oreId);
  if (!recipe || (stash.materials[recipe.input] ?? 0) < recipe.count || stash.kafra < recipe.cost) return undefined;
  const materials = { ...stash.materials };
  materials[recipe.input] = materials[recipe.input]! - recipe.count;
  if (materials[recipe.input] === 0) delete materials[recipe.input];
  materials[oreId] = (materials[oreId] ?? 0) + 1;
  return { ...stash, kafra: stash.kafra - recipe.cost, materials };
}

/** 依品質回傳一次重擲所收的卡普拉點數。 */
export function forgeRerollKafraCost(quality: ForgeQuality): number {
  return zenyToKafra(forgeRerollCost(quality));
}

export const FORGE_LOCK_KAFRA_COST = zenyToKafra(FORGE_LOCK_COST);

/** 扣除一次鑄造成本。材料、費用及候選由呼叫端一起寫入庫存。 */
export function payForgeReroll(
  stash: AccountStash, gear: GearInstance, index: number, rng: () => number = Math.random,
): AccountStash | undefined {
  const state = readForgeState(gear);
  if (!state || stash.inventory.find((entry) => entry.uid === gear.uid) !== gear) return undefined;
  const cost = forgeRerollKafraCost(forgeQualityAt(state.startQuality, gear.refine ?? 0));
  const owned = stash.materials[FORGE_REROLL_ORE] ?? 0;
  if (owned < 1 || stash.kafra < cost) return undefined;
  const result = beginForgeReroll(gear, index, rng);
  if (!result) return undefined;
  const materials = { ...stash.materials };
  if (owned > 1) materials[FORGE_REROLL_ORE] = owned - 1;
  else delete materials[FORGE_REROLL_ORE];
  return { ...replaceForgeGear(stash, result), materials, kafra: stash.kafra - cost };
}

/** 確認已扣費的候選或保留原值。 */
export function settleForgeReroll(stash: AccountStash, uid: string, index: number, candidate: number | null): AccountStash | undefined {
  const gear = stash.inventory.find((entry) => entry.uid === uid);
  const result = gear && finishForgeReroll(gear, index, candidate);
  return result && replaceForgeGear(stash, result);
}

/** 首次鎖定扣費，解除鎖定不扣費。 */
export function payForgeLock(stash: AccountStash, gear: GearInstance, index: number): AccountStash | undefined {
  if (stash.inventory.find((entry) => entry.uid === gear.uid) !== gear) return undefined;
  const state = readForgeState(gear);
  if (!state) return undefined;
  const cost = state.locks?.includes(index) ? 0 : FORGE_LOCK_KAFRA_COST;
  if (stash.kafra < cost) return undefined;
  const result = toggleForgeLock(gear, index);
  if (!result) return undefined;
  return { ...replaceForgeGear(stash, result), kafra: stash.kafra - cost };
}

/** 只置換鑄造成功的裝備實例。 */
function replaceForgeGear(stash: AccountStash, gear: GearInstance): AccountStash {
  return { ...stash, inventory: stash.inventory.map((entry) => entry.uid === gear.uid ? gear : entry) };
}

/** 取得開孔前的材料餘額和價格。 */
export function getBlacksmithSocketOffer(gear: GearInstance, stash: AccountStash, kind: ForgeSocketKind) {
  const quote = quoteForgeSocket(gear, kind);
  if (!quote) return undefined;
  const owned = quote.material === undefined ? stash.runeFragments ?? 0 : stash.materials[quote.material] ?? 0;
  const { zeny, ...socket } = quote;
  const kafra = zenyToKafra(zeny);
  return { ...socket, kafra, owned, available: quote.opened < quote.limit && owned >= quote.count && stash.kafra >= kafra };
}

/** 驗證最新裝備與餘額，同時開啟一個空孔並扣除費用。 */
export function openBlacksmithSocket(
  stash: AccountStash, gear: GearInstance, kind: ForgeSocketKind,
  characterId: string, otherCharacters: readonly EquipmentReference[],
): AccountStash | undefined {
  if (stash.inventory.find(({ uid }) => uid === gear.uid) !== gear || !isRefinableGear(gear, characterId) ||
      otherCharacters.some(({ id, equipped }) => id !== characterId && Object.values(equipped).includes(gear.uid))) return undefined;
  const offer = getBlacksmithSocketOffer(gear, stash, kind);
  if (!offer?.available) return undefined;

  const materials = { ...stash.materials };
  if (offer.material !== undefined) {
    const left = offer.owned - offer.count;
    if (left > 0) materials[offer.material] = left;
    else delete materials[offer.material];
  }
  const result = kind === ForgeSocketKind.Card ? { ...gear, cards: [...gear.cards, null] }
    : kind === ForgeSocketKind.Jewel ? { ...gear, jewels: [...(gear.jewels ?? []), null] }
    : { ...gear, runes: [...(gear.runes ?? []), null] };
  return {
    ...replaceForgeGear(stash, result), materials, kafra: stash.kafra - offer.kafra,
    ...(offer.material === undefined && { runeFragments: offer.owned - offer.count }),
  };
}

/** 扣除固定碎片及卡普拉點數，並在同一次結算記錄符文首次取得。 */
export function craftRune(stash: AccountStash, id: RuneId): AccountStash | undefined {
  const recipe = RUNES[id];
  const fragments = stash.runeFragments ?? 0;
  const cost = zenyToKafra(recipe.zeny);
  if (fragments < recipe.fragments || stash.kafra < cost) return undefined;
  return {
    ...stash, runeFragments: fragments - recipe.fragments, kafra: stash.kafra - cost,
    runes: { ...stash.runes, [id]: Math.min(Number.MAX_SAFE_INTEGER, (stash.runes?.[id] ?? 0) + 1) },
    runeCatalog: [...new Set([...(stash.runeCatalog ?? []), id])],
  };
}
