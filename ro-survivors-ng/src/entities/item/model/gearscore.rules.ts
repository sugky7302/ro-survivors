import { FORGE_QUALITIES } from './forge.data';
import { forgeQualityAt, readForgeState } from './forge.rules';
/**
 * 裝備分數（GearScore）純計算規則。
 * 來源：ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js
 * 識別名稱：H5, K_, V_, ax, W_, G5, X_, gg, Y_, xw, J_, Wu, Q_, Z_, eI, tI, oI, Xo
 *
 * 注意：遵守 FSD 邊界，不匯入 card / jewel / job entity；
 * 卡片與寶石的分數由較高層計算後以數值參數傳入，職業成長類型則內建於 JOB_SCALING_BY_ID 查表。
 */

import { EQUIPMENT_CATALOG } from './equipment';
import { BASIC_ATTACK_SKILL_ID } from './rarity';
import {
  getEffectiveItemTier,
  getSkillDamageAffixes,
  isTwoHandedWeapon,
} from './equipment.rules';
import { getGearStatEffects } from './gear-effects.rules';
import {
  computeRefinedBaseStats,
  defToDamageReduction,
  getGearAffixRefineMultiplier,
} from './refine.rules';
import type { GearInstance, ItemStatEffect, ItemTier, JobScalingKind } from './types';

/** 基礎角色拾取半徑（對應 bundle bJ.pickupRadius = 130） */
export const BASE_PICKUP_RADIUS = 130;

/** 基礎屬性分數權重表（對應 bundle H5） */
export const BASE_GS_WEIGHTS: Readonly<Record<string, number>> = {
  damageMult: 250,
  speedMult: 120,
  areaMult: 100,
  extraProjectiles: 30,
  armor: 4,
  damageReduction: 250,
  maxHp: 0.25,
  maxHpPct: 180,
  regen: 12,
  regenStill: 6,
  regenMoving: 6,
  regen5: 2,
  lifesteal: 300,
  discovery: 80,
  dotDmg: 80,
  critChance: 150,
  pierceChance: 60,
  critMult: 50,
  doubleChance: 150,
  flee: 220,
  expMult: 60,
  zenyMult: 30,
  potionMult: 20,
  bossUndeadMult: 70,
  bossEliteMult: 70,
  lowHpDamage: 40,
  lowHpBleed: 50,
  endureReduction: 60,
  endureReflect: 40,
  berserk: 20,
  bleedLifesteal: 50,
  petrifyChance: 80,
  stunChance: 120,
  revives: 60,
  castHaste: 60,
  haste: 250,
  atk: 0.3,
  matk: 0.3,
  str: 1,
  agi: 1.5,
  vit: 1.5,
  int: 1,
  dex: 1.5,
  luk: 1.5,
};

/** 依職業主軸覆寫的權重表（對應 bundle K_） */
export const SCALING_GS_WEIGHTS: Readonly<Record<JobScalingKind, Readonly<Record<string, number>>>> = {
  melee: {
    atk: 1.2,
    str: 3,
    dex: 1.5,
    reachMult: 80,
    critChance: 180,
    castHaste: 40,
  },
  ranged: {
    atk: 1.2,
    dex: 3,
    str: 1,
    projSpeedMult: 40,
    extraProjectiles: 50,
    critChance: 180,
    pierceChance: 150,
    castHaste: 40,
  },
  magic: {
    matk: 1.2,
    int: 3,
    dex: 2.5,
    atk: 0.2,
    str: 0.3,
    castHaste: 180,
    critChance: 180,
    doubleChance: 40,
  },
};

/** 相對基準比例計分權重（對應 bundle V_） */
export const RELATIVE_GS_WEIGHTS: Readonly<Record<string, number>> = {
  pickupRadius: 40,
};

/** 23 職業成長主軸對照表（來自 soul_linker J / c，僅供分數計算，不跨 slice 匯入 job） */
export const JOB_SCALING_BY_ID: Readonly<Record<string, JobScalingKind>> = {
  swordsman: 'melee',
  mage: 'magic',
  archer: 'ranged',
  acolyte: 'magic',
  thief: 'melee',
  merchant: 'melee',
  taekwon: 'melee',
  ninja: 'ranged',
  gunslinger: 'ranged',
  knight: 'melee',
  crusader: 'melee',
  wizard: 'magic',
  sage: 'magic',
  hunter: 'ranged',
  bard: 'ranged',
  priest: 'magic',
  monk: 'melee',
  assassin: 'melee',
  rogue: 'melee',
  blacksmith: 'melee',
  alchemist: 'melee',
  star_gladiator: 'melee',
  soul_linker: 'magic',
};

/** DEF 邊際分數權重基準點（對應 bundle ax = 20, W_） */
export const DEF_GS_REFERENCE_POINT = 20;
export const DEF_GS_WEIGHT =
  (BASE_GS_WEIGHTS['damageReduction'] ?? 250) *
  (defToDamageReduction(DEF_GS_REFERENCE_POINT + 1) -
    defToDamageReduction(DEF_GS_REFERENCE_POINT));

/** 階級與品質基礎分數常數（對應 bundle Q_ = 3, Z_ = 0.25） */
export const GS_TIER_BASE = 3;
export const GS_QUALITY_FACTOR = 0.25;

/** 技能傷害詞綴每 100% 傷害權重（對應 bundle xw = 60） */
export const GS_SKILL_AFFIX_WEIGHT = 60;

/** 雙手武器總分補償倍率（佔用主副手兩格，對應 bundle oI = 1.6） */
export const GS_TWO_HANDED_MULTIPLIER = 1.6;

/** 解析職業 ID 的成長主軸（未知職業預設 melee） */
export function getJobScaling(jobId: string): JobScalingKind {
  return JOB_SCALING_BY_ID[jobId] ?? 'melee';
}

/** 取得指定職業（或成長主軸）的完整屬性分數權重表（對應 bundle G5） */
export function getStatWeights(jobOrScaling: string): Record<string, number> {
  const scaling: JobScalingKind =
    jobOrScaling === 'melee' || jobOrScaling === 'ranged' || jobOrScaling === 'magic'
      ? jobOrScaling
      : getJobScaling(jobOrScaling);
  return { ...BASE_GS_WEIGHTS, ...SCALING_GS_WEIGHTS[scaling] };
}

/** 計算單一屬性增量的裝備分數貢獻（對應 bundle X_ / gg） */
export function scoreStatEffect(effect: ItemStatEffect, jobOrScaling: string): number {
  const relWeight = RELATIVE_GS_WEIGHTS[effect.stat];
  if (relWeight !== undefined) {
    return relWeight * (effect.value / BASE_PICKUP_RADIUS);
  }
  const weights = getStatWeights(jobOrScaling);
  return (weights[effect.stat] ?? 0) * effect.value;
}

/** 計算裝備基礎 ATK / MATK / DEF 的分數（對應 bundle Y_） */
export function scoreItemBaseStats(
  instance: Pick<GearInstance, 'itemId' | 'quality' | 'tier' | 'refine' | 'forge'>,
  jobOrScaling: string,
  fallbackTier: ItemTier = 1,
): number {
  const stats = computeRefinedBaseStats(instance, undefined, fallbackTier);
  const weights = getStatWeights(jobOrScaling);
  return (
    (weights['atk'] ?? 0) * stats.atk +
    (weights['matk'] ?? 0) * stats.matk +
    DEF_GS_WEIGHT * stats.def
  );
}

/**
 * 計算技能傷害詞綴的分數（對應 bundle J_）。
 * @param damagingSkills 該職業可使用的傷害技能 ID 集合（由呼叫端傳入；未傳入時僅計入 basic）
 */
export function scoreItemSkillAffixes(
  instance: Pick<GearInstance, 'affixes' | 'refine' | 'itemId' | 'forge'>,
  damagingSkills?: readonly string[],
): number {
  const skillSet = damagingSkills ? new Set(damagingSkills) : null;
  const affixes = getSkillDamageAffixes(instance.affixes, getGearAffixRefineMultiplier(instance));
  return affixes.reduce((sum, entry) => {
    const applies =
      entry.skill === BASIC_ATTACK_SKILL_ID || (skillSet !== null && skillSet.has(entry.skill));
    return sum + (applies ? entry.dmg * GS_SKILL_AFFIX_WEIGHT : 0);
  }, 0);
}

/** 計算裝備階級與品質的基礎分（對應 bundle eI） */
export function scoreItemTierAndQuality(
  instance: Pick<GearInstance, 'itemId' | 'quality' | 'tier' | 'refine' | 'forge'>,
  fallbackTier: ItemTier = 1,
): number {
  const def = EQUIPMENT_CATALOG[instance.itemId];
  if (!def || def.starter) return 0;
  const forge = readForgeState(instance);
  if (forge) {
    const quality = forgeQualityAt(forge.startQuality, instance.refine ?? 0);
    return FORGE_QUALITIES[quality].score + 3 * (getEffectiveItemTier(instance, fallbackTier) - 1);
  }
  return GS_TIER_BASE * getEffectiveItemTier(instance, fallbackTier) * (1 + GS_QUALITY_FACTOR * (instance.quality ?? 0));
}

/** 計算裝備本體分數（含基礎攻防、靜態詞條、隱性詞條、隨機詞綴、精煉、品質階級分，不含卡片與寶石，對應 bundle tI） */
export function scoreItemIntrinsic(
  instance: Pick<GearInstance, 'itemId' | 'quality' | 'tier' | 'refine' | 'affixes' | 'forge' | 'affixPoolRules'>,
  jobOrScaling: string,
  options?: { readonly fallbackTier?: ItemTier; readonly damagingSkills?: readonly string[] },
): number {
  const def = EQUIPMENT_CATALOG[instance.itemId];
  if (!def) return 0;
  const fallbackTier = options?.fallbackTier ?? 1;

  const bonusScore = getGearStatEffects(instance, fallbackTier, false).reduce(
    (sum, effect) => sum + scoreStatEffect(effect, jobOrScaling),
    0,
  );

  const total =
    scoreItemBaseStats(instance, jobOrScaling, fallbackTier) +
    bonusScore +
    scoreItemSkillAffixes(instance, options?.damagingSkills) +
    scoreItemTierAndQuality(instance, fallbackTier);

  return Math.max(0, Math.round(total));
}

/**
 * 計算裝備總分數（對應 bundle Xo）。
 * 卡片總分會納入雙手武器 1.6x 補償；寶石總分於補償後直接加總。
 */
export function calculateItemGearScore(
  instance: Pick<GearInstance, 'itemId' | 'quality' | 'tier' | 'refine' | 'affixes' | 'forge' | 'affixPoolRules'>,
  jobOrScaling: string,
  options?: {
    readonly cardScoresSum?: number;
    readonly jewelScoresSum?: number;
    readonly fallbackTier?: ItemTier;
    readonly damagingSkills?: readonly string[];
  },
): number {
  const def = EQUIPMENT_CATALOG[instance.itemId];
  if (!def) return 0;
  const intrinsic = scoreItemIntrinsic(instance, jobOrScaling, options);
  const cardsSum = options?.cardScoresSum ?? 0;
  const jewelsSum = options?.jewelScoresSum ?? 0;
  const basePlusCards = intrinsic + cardsSum;
  const scaled = isTwoHandedWeapon(def)
    ? Math.round(basePlusCards * GS_TWO_HANDED_MULTIPLIER)
    : basePlusCards;
  return scaled + jewelsSum;
}
