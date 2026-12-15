/** 基底容量獨立於品質、舊地圖階級及精煉。 */
export const BASE_LIMITS = {
  1: { refine: 7, fp: 6, cards: 1, affixes: 2, grafts: 0 },
  2: { refine: 9, fp: 10, cards: 1, affixes: 4, grafts: 0 },
  3: { refine: 10, fp: 14, cards: 2, affixes: 4, grafts: 1 },
} as const;

/** 初階沒有分支。升到二階後固定沿用當時的分支。 */
export interface BaseProgress {
  readonly tier: keyof typeof BASE_LIMITS;
  readonly fp: number;
  readonly branch?: 'power' | 'speed' | 'defense';
}

/** 驗證基底資料，拒絕超額 FP 和錯誤階段的分支。 */
export function isBaseProgress(value: unknown): value is BaseProgress {
  if (!value || typeof value !== 'object' || !('tier' in value) || !('fp' in value)) return false;
  const { tier, fp } = value;
  const branch = 'branch' in value ? value.branch : undefined;
  return (tier === 1 || tier === 2 || tier === 3) && typeof fp === 'number' &&
    Number.isSafeInteger(fp) && fp >= 0 && fp <= BASE_LIMITS[tier].fp &&
    (tier === 1 ? branch === undefined : branch === 'power' || branch === 'speed' || branch === 'defense');
}

/** 只回傳已解鎖的最高門檻。疾速使用整數，威力與防禦使用倍率增量。 */
export function baseThreshold(base: BaseProgress | undefined, refine = 0): number {
  if (!base || base.tier === 1 || refine < 7) return 0;
  const rank = refine >= 10 && base.tier === 3 ? 3 : refine >= 9 ? 2 : 1;
  return base.branch === 'speed' ? rank : rank * 0.02;
}

/** 具有階級數值表的一般詞綴。指定技能加級另依裝備資格處理。 */
export const EXALTED_STATS = ['more_melee', 'more_projectile', 'more_area', 'more_magic', 'extraEcho'] as const;
export const ELEMENT_AFFIXES = ['neutral', 'fire', 'water', 'wind', 'earth', 'poison', 'holy', 'dark'] as const;
export const SHAPE_AFFIXES = ['melee', 'projectile', 'area', 'physical', 'magic'] as const;
export const BASE_AFFIX_STATS = [
  ...ELEMENT_AFFIXES.map(id => `damage_${id}` as const),
  ...ELEMENT_AFFIXES.map(id => `resist_${id}` as const),
  ...SHAPE_AFFIXES.map(id => `shape_${id}` as const),
  'skillSummon', 'skillHealing', 'attackRate', 'echoRate',
  'str', 'agi', 'vit', 'int', 'dex', 'luk', 'cd', 'critDmg', 'armor', 'damageReduction'] as const;
