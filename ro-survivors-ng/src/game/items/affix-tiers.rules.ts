import { AFFIX_TIER_DATA } from './affix-tiers.catalog';
import type { ItemTier } from './item-tier.types';

/** 詞綴階級數（T1～T7）。 */
export const AFFIX_TIER_COUNT = 7;

/** 詞綴階級（1–7）。 */
export type AffixTier = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** 夾在 T1～T7 之間的整數階級。 */
function clampTier(value: number): AffixTier {
  const tier = Math.max(1, Math.min(AFFIX_TIER_COUNT, Math.trunc(value)));
  return tier as AffixTier;
}

// 同尺度的詞綴共用既有七階資料，不增加第二份數值表。
/** 依詞綴用途選用對應數值區間。實際資格由鑄造與掉落目錄驗證。 */
function bandKey(stat: string): string {
  if (stat.startsWith('damage_')) return 'elementDamage';
  if (stat.startsWith('shape_') || stat === 'skillSummon') return 'shape';
  if (stat === 'skillHealing') return 'healing';
  if (stat.startsWith('resist_') || stat === 'attackRate' || stat === 'echoRate') return 'cd';
  return stat;
}

/** 取得指定屬性的七階範圍；未登錄的屬性回傳 undefined。 */
export function affixTierBands(stat: string): readonly (readonly [number, number])[] | undefined {
  return AFFIX_TIER_DATA.bands[bandKey(stat)]?.ranges;
}

/** 取得指定屬性的最小單位（整數 1、一位小數 0.1、百分點 0.001）。 */
export function affixTierUnit(stat: string): number {
  return AFFIX_TIER_DATA.bands[bandKey(stat)]?.unit ?? 0.001;
}

/** 取得裝備等級（關卡階級 1–3）對應的詞綴階級上限。 */
export function affixTierCap(itemTier: ItemTier): AffixTier {
  return clampTier(AFFIX_TIER_DATA.equipmentLevelCaps[String(itemTier) as '1' | '2' | '3'] ?? AFFIX_TIER_COUNT);
}

/** 取得品質值（−1～5）對應的詞綴階級下限。 */
export function affixTierFloor(quality: number): AffixTier {
  const key = String(Math.max(-1, Math.min(5, Math.trunc(quality))));
  return clampTier(AFFIX_TIER_DATA.qualityFloors[key as '-1' | '0' | '1' | '2' | '3' | '4' | '5'] ?? 1);
}

/**
 * 解析這件裝備實際可用的詞綴階級區間。
 * 品質下限高於裝備等級上限時（例如等級 I 的遺物），以等級上限為準。
 */
export function affixTierRange(
  quality: number, itemTier: ItemTier,
): { readonly floor: AffixTier; readonly cap: AffixTier; readonly clamped: boolean } {
  const cap = affixTierCap(itemTier);
  const floor = affixTierFloor(quality);
  return { floor: clampTier(Math.min(floor, cap)), cap, clamped: floor > cap };
}

/** 擲階權重：越高階越稀有，公式為 `base^(k − 下限)`。 */
export function affixTierWeight(tier: number, floor: number): number {
  return Math.pow(AFFIX_TIER_DATA.weightBase, Math.max(0, tier - floor));
}

/** 依權重在 [下限, 上限] 之間擲出詞綴階級，消耗一次亂數。 */
export function rollAffixTier(
  floor: number, cap: number, rng: () => number, discovery = 0,
): AffixTier {
  const low = clampTier(Math.min(floor, cap));
  const high = clampTier(cap);
  const tiers: number[] = [];
  const weights: number[] = [];
  for (let tier = low; tier <= high; tier++) {
    tiers.push(tier);
    weights.push(affixTierWeight(tier, low) * (tier === high && high <= 5 ? 1 + Math.max(0, discovery) : 1));
  }
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let roll = rng() * total;
  for (let index = 0; index < tiers.length; index++) {
    roll -= weights[index]!;
    if (roll < 0) return tiers[index] as AffixTier;
  }
  return tiers[tiers.length - 1] as AffixTier;
}

/**
 * 依階級擲出詞綴數值。
 * 同一階級內均勻取整（整數屬性）或取到 0.1／0.01 的格點（其餘屬性），消耗一次亂數。
 */
export function rollAffixTierValue(stat: string, tier: AffixTier, rng: () => number): number | undefined {
  const band = affixTierBands(stat)?.[tier - 1];
  if (!band) return undefined;
  const [low, high] = band;
  const unit = affixTierUnit(stat);
  const steps = Math.round((high - low) / unit);
  if (steps <= 0) return low;
  const offset = Math.min(steps, Math.floor(rng() * (steps + 1)));
  return Math.round((low + offset * unit) * 10000) / 10000;
}

/** 檢查詞綴階級表是否涵蓋指定屬性。 */
export function hasAffixTierBand(stat: string): boolean {
  return Boolean(affixTierBands(stat));
}
