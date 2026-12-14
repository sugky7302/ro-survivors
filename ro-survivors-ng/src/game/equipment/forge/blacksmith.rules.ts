import { BASE_LIMITS, type BaseProgress } from '../base-progress';
/**
 * 鐵匠以同一筆庫存變更結算費用、精煉等級與保底。
 */

import type { Character } from '../../characters/character.types';
import { formatItemDisplayName, getEquipmentById } from '../equipment.rules';
import type { GearAffix } from '../equipment.types';
import { ForgeSocketKind, quoteForgeSocket } from '../forge-sockets.rules';
import { FORGE_MAX_REFINE } from '../forge.catalog';
import { ForgeQuality } from '../forge.constants';
import {
  beginForgeReroll, finishForgeReroll, forgeRerollCost, toggleForgeLock, FORGE_REROLL_ORE,
  FORGE_LOCK_COST, type ForgeState, attemptForge, readForgeState, forgeChance, forgeQualityForState,
  forgeStepAt, selectForgeAffix,
} from '../forge.rules';
import { getRefineKind, getBaseRefinement } from '../refine.rules';
import { RUNES } from '../runes.catalog';
import type { RuneId } from '../runes.schema';
import {
  beginTieredForgeReroll, finishTieredForgeReroll, quoteTieredForgeCraft, toggleTieredForgeLock,
} from '../tiered-forge-craft.rules';
import {
  migrateForgeRefinements, type AccountStash, type EquipmentReference, type GearInstance,
} from '../../inventory/account-stash';
import { zenyToKafra } from '../../inventory/zeny-to-kafra';

/** 顯示精煉成本與保底。舊精煉候選只供鑄造頁完成既有交易。 */
export interface BlacksmithRefinePreview {
  readonly currentLevel: number;
  readonly nextLevel: number;
  readonly maxLevel: number;
  readonly successRate: number;
  readonly failures: number;
  readonly kafra: number;
  readonly canRefine: boolean;
  readonly forge?: { readonly state: ForgeState; readonly quality: ForgeQuality };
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

/** 查詢方案 C 的點數費用與保底。未結算的舊鑄造交易會阻擋精煉。 */
export function getBlacksmithRefinePreview(
  gear: GearInstance,
  stash: AccountStash,
): BlacksmithRefinePreview | null {
  if (!getRefineKind(getEquipmentById(gear.itemId))) return null;
  const currentLevel = gear.refine ?? 0;
  if (!Number.isInteger(currentLevel) || currentLevel < 0) return null;
  const maxLevel = gear.baseProgress ? BASE_LIMITS[gear.baseProgress.tier].refine : FORGE_MAX_REFINE;
  const nextLevel = Math.min(maxLevel, currentLevel + 1);
  const step = forgeStepAt(nextLevel)!;
  const state = readForgeState(gear);
  // 版本未知或資料不完整時保留原實例。
  if (gear.forge !== undefined && !state) return null;
  const kafra = zenyToKafra(step.zeny);
  const failures = state?.failures ?? gear.refinement?.failures ?? 0;
  return {
    currentLevel, nextLevel, maxLevel, failures, kafra,
    successRate: currentLevel < maxLevel ? forgeChance(step, failures) : 0,
    canRefine: !state?.pending && !state?.reroll && !gear.qualityUpgrade?.craft?.pending &&
      currentLevel < maxLevel && stash.kafra >= kafra,
    ...(state && { forge: { state, quality: forgeQualityForState(state, currentLevel) } }),
  };
}

/** 結算一次精煉。失敗保留裝備並累積保底，無法嘗試時保留原庫存。 */
export function performLocalRefine(
  character: Character,
  stash: AccountStash,
  uid: string,
  otherCharacters: readonly EquipmentReference[] = [],
  rng: () => number = Math.random,
): BlacksmithRefineOutcome {
  const noop: BlacksmithRefineOutcome = {
    attempted: false, success: false, destroyed: false, itemName: '', previousRefine: 0,
    newRefine: 0, destroyedCards: [], character, stash,
  };
  const original = stash.inventory.find((gear) => gear.uid === uid);
  if (!original || !isRefinableGear(original, character.id) ||
      otherCharacters.some((c) => c.id !== character.id && Object.values(c.equipped).includes(uid))) return noop;
  const preview = getBlacksmithRefinePreview(original, stash);
  if (!preview?.canRefine) return noop;

  const stock = migrateForgeRefinements(stash);
  const gear = stock.inventory.find((entry) => entry.uid === uid)!;
  const forged = preview.forge ? attemptForge(gear, rng) : undefined;
  if (preview.forge && !forged) return noop;
  const success = forged?.success ?? (preview.successRate === 100 || rng() * 100 < preview.successRate);
  const newRefine = success ? preview.nextLevel : preview.currentLevel;
  const updated = forged?.gear ?? {
    ...gear, refine: newRefine,
    refinement: { ...getBaseRefinement(gear), failures: success ? 0 : preview.failures + 1 },
  };
  return {
    attempted: true, success, destroyed: false,
    itemName: formatItemDisplayName({
      itemId: gear.itemId, refine: gear.refine, affixes: gear.affixes as readonly GearAffix[] | undefined,
    }),
    previousRefine: preview.currentLevel, newRefine, destroyedCards: [], character,
    stash: {
      ...stock, kafra: stock.kafra - preview.kafra,
      inventory: stock.inventory.map((entry) => entry.uid === uid ? updated : entry),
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
  if (stash.inventory.find((entry) => entry.uid === gear.uid) !== gear) return undefined;
  const tiered = gear.qualityUpgrade ? quoteTieredForgeCraft(gear) : undefined;
  const state = gear.qualityUpgrade ? undefined : readForgeState(gear);
  const quality = tiered?.quality ?? (state && forgeQualityForState(state, gear.refine ?? 0));
  if (quality === undefined) return undefined;
  const cost = forgeRerollKafraCost(quality);
  const owned = stash.materials[FORGE_REROLL_ORE] ?? 0;
  if (owned < 1 || stash.kafra < cost) return undefined;
  const result = tiered ? beginTieredForgeReroll(gear, index, rng) : beginForgeReroll(gear, index, rng);
  if (!result) return undefined;
  const materials = { ...stash.materials };
  if (owned > 1) materials[FORGE_REROLL_ORE] = owned - 1;
  else delete materials[FORGE_REROLL_ORE];
  return { ...replaceForgeGear(stash, result), materials, kafra: stash.kafra - cost };
}

/** 確認已扣費的候選或保留原值。 */
export function settleForgeReroll(stash: AccountStash, uid: string, index: number, candidate: number | null): AccountStash | undefined {
  const gear = stash.inventory.find((entry) => entry.uid === uid);
  const result = gear && (gear.qualityUpgrade
    ? finishTieredForgeReroll(gear, index, candidate) : finishForgeReroll(gear, index, candidate));
  return result && replaceForgeGear(stash, result);
}

/** 首次鎖定扣費，解除鎖定不扣費。 */
export function payForgeLock(stash: AccountStash, gear: GearInstance, index: number): AccountStash | undefined {
  if (stash.inventory.find((entry) => entry.uid === gear.uid) !== gear) return undefined;
  const tiered = gear.qualityUpgrade ? quoteTieredForgeCraft(gear) : undefined;
  const state = tiered?.state ?? (!gear.qualityUpgrade ? readForgeState(gear) : undefined);
  if (!state) return undefined;
  const cost = state.locks?.includes(index) ? 0 : FORGE_LOCK_KAFRA_COST;
  if (stash.kafra < cost) return undefined;
  const result = tiered ? toggleTieredForgeLock(gear, index) : toggleForgeLock(gear, index);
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

/** 依部位列出合法升階分支。三階保留原分支。 */
export function promotionBranches(gear: GearInstance): readonly NonNullable<BaseProgress['branch']>[] {
  const base = gear.baseProgress;
  const kind = getRefineKind(getEquipmentById(gear.itemId));
  if (!kind || !base || base.tier === 3 || gear.unid || gear.forge || gear.qualityUpgrade) return [];
  if (base.branch) return [base.branch];
  return kind === 'weapon' ? ['power', 'speed'] : ['defense'];
}

/** 確認持有權與升階石後一次換入新裝備。失敗不扣庫存，成功只補 FP 差額和空孔。 */
export function promoteBase(
  stash: AccountStash, gear: GearInstance, branch: NonNullable<BaseProgress['branch']>,
  characterId: string, others: readonly EquipmentReference[],
): AccountStash | undefined {
  const base = gear.baseProgress;
  if (!base || !stash.inventory.includes(gear) || !isRefinableGear(gear, characterId) ||
      !promotionBranches(gear).includes(branch) ||
      others.some(c => c.id !== characterId && Object.values(c.equipped).includes(gear.uid))) return;
  const tier = base.tier === 1 ? 2 : 3;
  const count = stash.baseStones?.[tier] ?? 0;
  if (!Number.isSafeInteger(count) || count < 1) return;
  const limit = BASE_LIMITS[tier];
  const fp = base.fp + limit.fp - BASE_LIMITS[base.tier].fp;
  const next: GearInstance = {
    ...gear, baseProgress: { tier, fp, branch },
    cards: Array.from({ length: limit.cards }, (_, i) => gear.cards[i] ?? null),
    runes: Array.from({ length: limit.runes }, (_, i) => gear.runes?.[i] ?? null),
  };
  return { ...stash, baseStones: { ...stash.baseStones, [tier]: count - 1 },
    inventory: stash.inventory.map(item => item === gear ? next : item) };
}
