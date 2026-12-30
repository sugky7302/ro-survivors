import { HUNT_PRESETS, HUNT_CAPS, DIFFICULTY_SLIDERS, TIER3_MODIFIERS, TIER3_MODIFIER_MIN_STAGE_TIER, TIER3_MODIFIER_STEP_BONUS } from './difficulty.catalog';
import { HuntLevel, type Tier3ModifierKey } from './difficulty.constants';
import { calculateBaseRewardMult, clearTier3Modifiers } from './difficulty.rules';
import type { DifficultyConfig } from './difficulty.types';

const FIELD_TABLES = {
  normal: 1, hard: 1, custom: 1, nightmare: 2, hell1: 3, hell2: 3, hell3: 3, hell4: 4, hell5: 4, hell6: 4,
} as const satisfies Record<HuntLevel, number>;

/** 依已驗證的預設選擇掉落表。自訂滑桿沿用普通表。 */
export function fieldTable(level: HuntLevel = 'normal') {
  return FIELD_TABLES[level];
}

// 快照需按當時的五項倍率辨識，不能只查詢目前開放的選項。
const SAVED_LEVELS = Object.keys(HUNT_PRESETS) as (keyof typeof HUNT_PRESETS)[];

/** 新局僅提供四種難度。地獄沿用原先最高難度的識別碼、掉落表與怪物等級。 */
export const HUNT_LEVELS = [HuntLevel.Normal, HuntLevel.Hard, HuntLevel.Nightmare, HuntLevel.Hell6] as const;
export const OATH_LEVEL = HuntLevel.Hell6;
export { HUNT_CAPS };

/** 只替換敵人強度，保留倍速、選卡、累積升級及合法的追加規則。 */
export function applyHuntLevel(config: DifficultyConfig, level: (typeof HUNT_LEVELS)[number]): DifficultyConfig {
  const next = { ...config, ...HUNT_PRESETS[level], easy: 0 } as const;
  return level === OATH_LEVEL ? next : clearTier3Modifiers(next);
}

/** 透過實際滑桿值辨認預設。舊設定不需升版，也不會被四捨五入到最近一級。 */
export function huntLevel(config: DifficultyConfig): HuntLevel {
  if (config.easy) return HuntLevel.Custom;
  return SAVED_LEVELS.find(level => DIFFICULTY_SLIDERS.every(({ key }) =>
    HUNT_PRESETS[level][key] === config[key])) ?? HuntLevel.Custom;
}

/** 將舊偏好轉成新局可用的難度。簡易與自訂回到普通，舊地獄各級統一為地獄。 */
export function huntPreference(config: DifficultyConfig): DifficultyConfig {
  const level = huntLevel(config);
  if (level === HuntLevel.Custom) return applyHuntLevel(config, HuntLevel.Normal);
  return applyHuntLevel(config, HUNT_LEVELS.find(current => current === level) ?? HuntLevel.Hell6);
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
    jewel: Math.min(jewel, raw), card: Math.min(card, raw),
    /** 未封頂前的倍率，供畫面判斷是否已達上限。 */
    raw,
    saturated: count > 0 && base * (1 + bonus - TIER3_MODIFIER_STEP_BONUS) >= Math.max(exp, gear, jewel, card),
  };
}

/** 提供開局、還原與畫面預覽共用的獎勵倍率。 */
export type HuntRewards = ReturnType<typeof huntRewards>;
