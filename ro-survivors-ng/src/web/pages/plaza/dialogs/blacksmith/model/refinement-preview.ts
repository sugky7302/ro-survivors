import type { GearInstance } from '@game/inventory';
import { computeRefinedBaseStats, forgeStepAt, getBaseRefinement, type getBlacksmithRefinePreview } from '@game/equipment';

/** 顯示升級前後的數值。 */
interface GainRow {
  readonly k: string;
  readonly x: string;
  readonly y: string;
}

/** 顯示階梯機率。下一級的機率包含已累計的保底。 */
export function rateOf(step: number, info: NonNullable<ReturnType<typeof getBlacksmithRefinePreview>>): number {
  if (step === info.nextLevel && info.currentLevel < info.maxLevel) return info.successRate;
  return forgeStepAt(step)?.chance ?? 0;
}

/** 顯示指定精煉等級下非零的固有攻防值。 */
export function baseStatsText(gear: GearInstance, level: number): string {
  const s = computeRefinedBaseStats(gear, level);
  const parts: string[] = [];
  if (s.atk > 0) parts.push(`+${s.atk} ATK`);
  if (s.matk > 0) parts.push(`+${s.matk} MATK`);
  if (s.def > 0) parts.push(`DEF ${s.def}`);
  return parts.join(' · ') || '—';
}

/** 預覽本次精煉的基礎攻防。裝備進入新版精煉後沿用當前品質。 */
export function gainRows(gear: GearInstance, info: ReturnType<typeof getBlacksmithRefinePreview>): GainRow[] {
  if (!info || info.currentLevel >= info.maxLevel) return [];
  const projectedGear = info.forge
    ? { ...gear, forge: { ...info.forge.state, refineQuality: info.forge.quality } }
    : { ...gear, refinement: getBaseRefinement(gear) };
  const current = computeRefinedBaseStats(gear, info.currentLevel);
  const next = computeRefinedBaseStats(projectedGear, info.nextLevel);
  return ([
    ['ATK', current.atk, next.atk], ['MATK', current.matk, next.matk], ['DEF', current.def, next.def],
  ] as const).filter(([, before, after]) => before > 0 || after > 0)
    .map(([k, before, after]) => ({ k, x: String(before), y: String(after) }));
}
