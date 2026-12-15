/** 一個角色最多保存的盤面組數。 */
export const MAX_LAYOUTS = 3;
/** 流派共鳴所需同流派職業符文數量。 */
export const RESONANCE_COUNT = 3;
/** 流派共鳴對每顆符文的容量減免。 */
export const RESONANCE_DISCOUNT = 1;
/** 全盤最多可放的轉換符文數量。 */
export const MAX_CONVERT_RUNES = 1;
/** 指名技能符文讓該招學習權重提升到的值。 */
export const NAMED_SKILL_WEIGHT = 200;
/** 各職階的容量。一轉、二轉、進階二轉、三轉。 */
export const CAPACITY_BY_TIER = { first: 8, second: 12, advanced: 14, third: 18 } as const;
/** 符文容量費用的合法範圍。 */
export const COST_RANGE = { min: 1, max: 5 } as const;
/** 各模組允許的費用區間。 */
export const MODULE_COST: Readonly<Record<'amp' | 'threshold' | 'trigger' | 'convert', readonly [number, number]>> = {
  amp: [1, 2], threshold: [2, 3], trigger: [3, 4], convert: [5, 5],
};
