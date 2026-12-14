import { BASE_LIMITS } from './base-progress';
import { forgeRefineMultiplier, forgeRuleAt, readForgeState } from './forge.rules';
/**
 * 裝備精煉與基礎數值計算純規則（對應 bundle R5, pb, ic, j_, ed, C_, B_, kn, D_）。
 * 所有函式皆為無副作用純函式；精煉失敗不降級，不損毀。
 */

import { EQUIPMENT_CATALOG } from './equipment.catalog';
import { getRarityByIndex, ITEM_TIERS, WEAPON_BASE_DAMAGE_RANGE } from '../items/rarity.catalog';
import {
  DEF_FORMULA_CONSTANT,
  MAGIC_WEAPON_ATK_RATIO,
  MAGIC_WEAPON_TYPES,
  MAX_REFINE_LEVEL,
  REFINE_ORE_IDS,
  REFINE_ORE_PRICES,
  REFINE_STAT_STEPS,
  REFINE_SUCCESS_RATES,
  SAFE_REFINE_LEVEL,
  SLOT_BASE_DEF,
  WEAPON_TYPE_POWER_WEIGHTS,
} from './refine.catalog';
import {
  getEffectiveItemTier,
  getTierDefinition,
  isRelicItem,
  isTwoHandedWeapon,
} from './equipment.rules';
import {
  GearSlotKind,
  type ComputedItemBaseStats,
  type EquipmentDefinition,
  type GearInstance,
  type ItemTier,
  type RefineAttemptResult,
  type RefineKind,
  type RefinementState,
  type RefineOreId,
} from './equipment.types';

/**
 * 判定裝備精煉分類（對應 bundle R5 / au）。
 * 新手裝、飾品（acc）、頭中（head_mid）、頭下（head_low）不可精煉，回傳 null。
 */
export function getRefineKind(def: EquipmentDefinition | undefined): RefineKind | null {
  if (
    !def ||
    def.starter ||
    def.slot === GearSlotKind.Acc ||
    def.slot === GearSlotKind.HeadMid ||
    def.slot === GearSlotKind.HeadLow
  ) {
    return null;
  }
  return def.slot === GearSlotKind.Weapon ? 'weapon' : 'armor';
}

/** 檢查裝備實例目前是否仍可繼續精煉 */
export function canRefineInstance(instance: Pick<GearInstance, 'itemId' | 'refine' | 'baseProgress'>): boolean {
  const def = EQUIPMENT_CATALOG[instance.itemId];
  const refine = instance.refine ?? 0;
  return getRefineKind(def) !== null && refine < (instance.baseProgress ? BASE_LIMITS[instance.baseProgress.tier].refine : MAX_REFINE_LEVEL);
}

/**
 * 取得目標精煉等級（1..10）所需礦石 ID（對應 bundle pb）。
 * +1..+4: 強化武器金屬-級數一 (1010)
 * +5..+7: 強化武器金屬-級數二 (1011)
 * +8..+10: 武器用神之金屬 (984)，防具用鋁 (985)
 */
export function getRefineOreId(kind: RefineKind, targetLevel: number): RefineOreId {
  if (targetLevel <= 4) return REFINE_ORE_IDS.phracon;
  if (targetLevel <= 7) return REFINE_ORE_IDS.emveretarcon;
  return kind === 'weapon' ? REFINE_ORE_IDS.oridecon : REFINE_ORE_IDS.elunium;
}

/** 取得礦石商店單價（無販售者回傳 0） */
export function getRefineOrePrice(oreId: RefineOreId): number {
  return REFINE_ORE_PRICES[oreId] ?? 0;
}

/** 取得目標精煉等級（1..10）的成功率（0..100，對應 bundle ic） */
export function getRefineSuccessRate(targetLevel: number): number {
  return REFINE_SUCCESS_RATES[targetLevel - 1] ?? 0;
}

/** 取得安全精煉等級上限（永遠為 4，對應 bundle j_） */
export function getSafeRefineLevel(): number {
  return SAFE_REFINE_LEVEL;
}

/**
 * 計算精煉屬性倍率（對應 bundle ed）。
 * +0 = 1.00；+4 = 1.16；+7 = 1.34；+10 = 1.70。
 */
export function getRefineMultiplier(refineLevel: number = 0): number {
  const clamped = Math.max(0, Math.min(MAX_REFINE_LEVEL, Math.trunc(refineLevel)));
  let bonus = 0;
  for (let i = 0; i < clamped; i++) {
    bonus += REFINE_STAT_STEPS[i] ?? 0;
  }
  return 1 + bonus;
}

/** 計算販售已精煉裝備時返還的礦石折半金幣（對應 bundle C_） */
export function getRefineSellRefund(kind: RefineKind, refineLevel: number): number {
  const clamped = Math.max(0, Math.min(MAX_REFINE_LEVEL, Math.trunc(refineLevel)));
  let total = 0;
  for (let lv = 1; lv <= clamped; lv++) {
    const oreId = getRefineOreId(kind, lv);
    total += Math.floor(getRefineOrePrice(oreId) / 2);
  }
  return total;
}

/** 將非負防禦換算為減傷率，防禦等於 D03 常數時減傷一半。 */
export function defToDamageReduction(def: number): number {
  return def > 0 ? def / (def + DEF_FORMULA_CONSTANT) : 0;
}

/**
 * 計算未精煉前的裝備基礎 ATK / MATK / DEF（對應 bundle B_）。
 * 聖物（Relic）額外 +1 階級上限夾至最高階。
 */
export function computeRawBaseStats(
  instance: Pick<GearInstance, 'itemId' | 'quality' | 'tier' | 'forge' | 'refine'>,
  fallbackTier: ItemTier = 1,
  previewLevel?: number,
): ComputedItemBaseStats {
  const def = EQUIPMENT_CATALOG[instance.itemId];
  if (!def || def.starter) {
    return { atk: 0, matk: 0, def: 0 };
  }
  const maxTier = ITEM_TIERS[ITEM_TIERS.length - 1]?.tier ?? 3;
  const effectiveTier = Math.min(
    maxTier,
    getEffectiveItemTier(instance, fallbackTier) + (isRelicItem(instance.itemId) ? 1 : 0),
  );
  const tierDef = getTierDefinition(effectiveTier);
  const forge = readForgeState(instance);
  const qualityMult = forge
    ? forgeRuleAt(forge, previewLevel ?? instance.refine ?? 0).baseMultiplier
    : undefined;

  if (def.slot !== GearSlotKind.Weapon) {
    const slotDef = SLOT_BASE_DEF[def.slot] ?? 0;
    return { atk: 0, matk: 0, def: slotDef * tierDef.mult * (qualityMult ?? 1) };
  }

  const [minDmg, maxDmg] = WEAPON_BASE_DAMAGE_RANGE;
  const wtype = def.wtype;
  const powerWeight =
    (wtype && WEAPON_TYPE_POWER_WEIGHTS[wtype]) ?? (isTwoHandedWeapon(def) ? 0.8 : 0.15);
  const rarityBaseMult = qualityMult ?? getRarityByIndex(instance.quality ?? 0).baseMult;
  const rawPower = (minDmg + (maxDmg - minDmg) * powerWeight) * tierDef.weaponMult * rarityBaseMult;

  if (wtype && MAGIC_WEAPON_TYPES.has(wtype)) {
    return { atk: rawPower * MAGIC_WEAPON_ATK_RATIO, matk: rawPower, def: 0 };
  }
  return {
    atk: rawPower,
    matk: def.base?.matk ? rawPower : 0,
    def: 0,
  };
}

/**
 * 計算套用精煉倍率後的裝備基礎 ATK / MATK / DEF（對應 bundle kn）。
 */
export function computeRefinedBaseStats(
  instance: Pick<GearInstance, 'itemId' | 'quality' | 'tier' | 'refine' | 'baseProgress' | 'forge' | 'refinement'>,
  overrideRefine?: number,
  fallbackTier: ItemTier = 1,
): ComputedItemBaseStats {
  const level = overrideRefine ?? instance.refine ?? 0;
  const forge = readForgeState(instance);
  const raw = computeRawBaseStats(instance, fallbackTier, level);
  const mult = instance.baseProgress
    ? 1 + 0.03 * Math.min(BASE_LIMITS[instance.baseProgress.tier].refine, Math.max(0, level))
    : forge || instance.refinement?.version === 1 ? forgeRefineMultiplier(level) : getRefineMultiplier(level);
  return {
    atk: Math.round(raw.atk * mult),
    matk: Math.round(raw.matk * mult),
    def: Math.round(raw.def * mult * 10) / 10,
  };
}

/** 取得原生底材固定效果的精煉倍率。升階只重擲實例詞綴。 */
export function getGearInnateRefineMultiplier(
  instance: Pick<GearInstance, 'itemId' | 'refine' | 'baseProgress' | 'forge' | 'refinement' | 'qualityUpgrade'>,
): number {
  if (instance.baseProgress || readForgeState(instance)) return 1;
  const level = instance.refinement?.version === 1 ? instance.refinement.legacyAffixLevel : instance.refine;
  return getRefineMultiplier(level);
}

/** 取得實例詞綴倍率。已升階的詞綴直接保存生效值。 */
export function getGearAffixRefineMultiplier(
  instance: Pick<GearInstance, 'itemId' | 'refine' | 'baseProgress' | 'forge' | 'refinement' | 'qualityUpgrade'>,
): number {
  return instance.qualityUpgrade?.version === 1 ? 1 : getGearInnateRefineMultiplier(instance);
}

/** 取得一般裝備的新版精煉狀態。尚未操作過時保存既有詞綴倍率。 */
export function getBaseRefinement(instance: Pick<GearInstance, 'refine' | 'refinement'>): RefinementState {
  return instance.refinement ?? { version: 1, legacyAffixLevel: instance.refine ?? 0, failures: 0 };
}

/**
 * 純函式執行一次精煉嘗試（對應 bundle D_ 的不可變版本）。
 * 失敗時不降級、不損毀，回傳原實例；成功時回傳 refine + 1 的新實例。
 */
export function attemptRefine(
  instance: GearInstance,
  rng: () => number = Math.random,
): RefineAttemptResult {
  const fromLevel = instance.refine ?? 0;
  const def = EQUIPMENT_CATALOG[instance.itemId];
  const kind = getRefineKind(def);
  if (!kind || !canRefineInstance(instance)) {
    return {
      attempted: false,
      success: false,
      destroyed: false,
      fromLevel,
      toLevel: fromLevel,
      oreId: null,
      chance: 0,
      instance,
    };
  }
  const nextLevel = fromLevel + 1;
  const oreId = getRefineOreId(kind, nextLevel);
  const chance = getRefineSuccessRate(nextLevel);
  const success = rng() * 100 < chance;
  // 爆裝：超過安全值（+4）且失敗時銷毀，鑲嵌卡片一併銷毀（不退回）。
  const destroyed = !success && nextLevel > SAFE_REFINE_LEVEL;
  return {
    attempted: true,
    success,
    destroyed,
    fromLevel,
    toLevel: success ? nextLevel : fromLevel,
    oreId,
    chance,
    instance: success
      ? { ...instance, refine: nextLevel }
      : destroyed
        ? { ...instance, cards: [] }
        : instance,
  };
}
