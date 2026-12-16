import { HUNT_PRESETS, HUNT_CAPS, DIFFICULTY_SLIDERS, TIER3_MODIFIERS, TIER3_MODIFIER_MIN_STAGE_TIER, TIER3_MODIFIER_STEP_BONUS } from './difficulty.catalog';
import { HuntLevel, type Tier3ModifierKey } from './difficulty.constants';
import { calculateBaseRewardMult } from './difficulty.rules';
import type { DifficultyConfig } from './difficulty.types';

const FIELD_TABLES = {
  normal: 1, hard: 1, custom: 1, nightmare: 2, hell1: 3, hell2: 3, hell3: 3, hell4: 4, hell5: 4, hell6: 4,
} as const satisfies Record<HuntLevel, number>;

/** 依已驗證的預設選擇掉落表。自訂滑桿沿用普通表。 */
export function fieldTable(level: HuntLevel = 'normal') {
  return FIELD_TABLES[level];
}

export const HUNT_LEVELS = Object.keys(HUNT_PRESETS) as (keyof typeof HUNT_PRESETS)[];
export { HUNT_CAPS };

/** 只替換敵人強度，保留倍速、選卡、累積升級及合法的追加規則。 */
export function applyHuntLevel(config: DifficultyConfig, level: keyof typeof HUNT_PRESETS): DifficultyConfig {
  return { ...config, ...HUNT_PRESETS[level], easy: 0 };
}

/** 透過實際滑桿值辨認預設。舊設定不需升版，也不會被四捨五入到最近一級。 */
export function huntLevel(config: DifficultyConfig): HuntLevel {
  if (config.easy) return HuntLevel.Custom;
  return HUNT_LEVELS.find(level => DIFFICULTY_SLIDERS.every(({ key }) =>
    HUNT_PRESETS[level][key] === config[key])) ?? HuntLevel.Custom;
}

/** 依目錄順序取得勾選項目，讓快照能檢查重複或偽造的規則。 */
export function huntModifiers(config: DifficultyConfig): Tier3ModifierKey[] {
  return TIER3_MODIFIERS.filter(({ key }) => config[key] === 1).map(({ key }) => key);
}

/** 簡易模式與追加規則互斥。無首領的狩獵不能啟用強化首領。 */
export function allowsHuntModifier(key: Tier3ModifierKey, tier: number, easy: boolean, hasBoss: boolean): boolean {
  return !easy && tier >= TIER3_MODIFIER_MIN_STAGE_TIER && (key !== 'bossUp' || hasBoss);
}

/** 以普通無規則為基準，分項封頂。卡片倍率僅適用於允許加成的區域來源。 */
export function huntRewards(config: DifficultyConfig, tier: number, hasBoss: boolean) {
  const base = calculateBaseRewardMult(config);
  const count = huntModifiers(config).filter(key => allowsHuntModifier(key, tier, !!config.easy, hasBoss)).length;
  const bonus = count * TIER3_MODIFIER_STEP_BONUS;
  const raw = base * (1 + bonus);
  const { exp, gear, jewel, card } = HUNT_CAPS;
  return {
    base, bonus, exp: Math.min(exp, raw), gear: Math.min(gear, raw),
    // 金幣倍率沿用經驗的上限，只放大擊殺掉落的金幣。
    gold: Math.min(exp, raw),
    jewel: Math.min(jewel, raw), card: Math.min(card, raw),
    /** 未封頂前的倍率，供畫面判斷是否已達上限。 */
    raw,
    saturated: count > 0 && base * (1 + bonus - TIER3_MODIFIER_STEP_BONUS) >= Math.max(exp, gear, jewel, card),
  };
}

/** 提供開局、還原與畫面預覽共用的獎勵倍率。 */
export type HuntRewards = ReturnType<typeof huntRewards>;
