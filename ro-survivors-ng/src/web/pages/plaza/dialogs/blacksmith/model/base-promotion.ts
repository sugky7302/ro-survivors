import { BASE_LIMITS, baseThreshold, type BaseProgress } from '@game/equipment';

/** 基底升階可選的加成分支。 */
export type BaseBranch = NonNullable<BaseProgress['branch']>;

/** 基底升階前後的一列比較。鍛造點數與加成由畫面格式化。 */
export interface PromotionRow {
  readonly key: 'refineCap' | 'fp' | 'affixSlots' | 'cardSlots' | 'graftSlots' | 'bonus';
  readonly before: number;
  readonly after: number;
  /** 僅鍛造點數使用，依序為升階前後的上限。 */
  readonly max?: readonly [before: number, after: number];
  /** 僅加成使用，為解鎖該加成的精煉值。 */
  readonly level?: number;
}

/** 取得升階目標。三階已是最高，不回傳目標。 */
export function promotionTarget(base: BaseProgress): 2 | 3 | undefined {
  return base.tier === 1 ? 2 : base.tier === 2 ? 3 : undefined;
}

/** 目標階級會解鎖加成的精煉值。 */
export function bonusLevels(tier: 2 | 3): readonly number[] {
  return tier === 2 ? [7, 9] : [7, 9, 10];
}

/** 取得指定分支在該階級與精煉值的加成，疾速為整數，其餘為百分比。 */
export function branchBonus(tier: 2 | 3, branch: BaseBranch, level: number): number {
  const value = baseThreshold({ tier, fp: 0, branch }, level);
  return branch === 'speed' ? value : Math.round(value * 100);
}

/** 列出升階會改變的容量與新解鎖的加成。嫁接只在數量改變時列出。 */
export function promotionRows(base: BaseProgress, branch: BaseBranch): readonly PromotionRow[] {
  const tier = promotionTarget(base);
  if (!tier) return [];
  const from = BASE_LIMITS[base.tier];
  const to = BASE_LIMITS[tier];
  const level = tier === 2 ? 7 : 10;
  const rows: PromotionRow[] = [
    { key: 'refineCap', before: from.refine, after: to.refine },
    { key: 'fp', before: base.fp, after: base.fp + to.fp - from.fp, max: [from.fp, to.fp] },
    { key: 'affixSlots', before: from.affixes, after: to.affixes },
    { key: 'cardSlots', before: from.cards, after: to.cards },
    { key: 'graftSlots', before: from.grafts, after: to.grafts },
    { key: 'bonus', before: 0, after: branchBonus(tier, branch, level), level },
  ];
  return rows.filter(row => row.key !== 'graftSlots' || row.before !== row.after);
}
