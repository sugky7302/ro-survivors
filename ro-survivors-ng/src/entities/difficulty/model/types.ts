/**
 * 難度設定實體型別定義。
 * 涵蓋 5 個難度滑桿、倍速（pace）、拾取倍率（pick）、銀行／簡易模式與 Tier 3 詞條旗標。
 * 不匯入其他 entity slice，不直接存取 localStorage。
 */

/** 5 個難度滑桿鍵值 */
export const DifficultySliderKey = {
  Count: 'count',
  Damage: 'damage',
  Hp: 'hp',
  Speed: 'speed',
  Events: 'events',
} as const;
/** 由 DifficultySliderKey 常數取得可用值。 */
export type DifficultySliderKey = (typeof DifficultySliderKey)[keyof typeof DifficultySliderKey];

/** 4 個 Tier 3 詞條開關鍵值 */
export const Tier3ModifierKey = {
  BossUp: 'bossUp',
  Revenge: 'revenge',
  Totem: 'totem',
  Caster: 'caster',
} as const;
/** 由 Tier3ModifierKey 常數取得可用值。 */
export type Tier3ModifierKey = (typeof Tier3ModifierKey)[keyof typeof Tier3ModifierKey];

/** 單機遊戲速度選項（1x / 2x / 3x，對應 bundle hh） */
export const DifficultyPace = {
  Normal: 1,
  Double: 2,
  Triple: 3,
} as const;
/** 由 DifficultyPace 常數取得有效遊戲速度。 */
export type DifficultyPace = (typeof DifficultyPace)[keyof typeof DifficultyPace];

/** 0 或 1 的布林開關旗標（與原版存檔相容） */
export type BinaryFlag = 0 | 1;

/** 難度滑桿靜態定義（對應 bundle Fi） */
export interface DifficultySliderDefinition {
  readonly key: DifficultySliderKey;
  readonly name: string;
  readonly min: number;
  readonly max: number;
  readonly soloMax: number;
}

/** Tier 3 難度詞條靜態定義（對應 bundle Br） */
export interface Tier3ModifierDefinition {
  readonly key: Tier3ModifierKey;
  readonly bit: number;
  readonly name: string;
  readonly desc: string;
}

/** 完整難度設定結構（與 ro-survivors.difficulty.v1 JSON 相容） */
export interface DifficultyConfig {
  readonly count: number;
  readonly damage: number;
  readonly hp: number;
  readonly speed: number;
  readonly events: number;
  readonly pace?: DifficultyPace;
  readonly pick?: number;
  readonly bank?: BinaryFlag;
  readonly easy?: BinaryFlag;
  readonly bossUp?: BinaryFlag;
  readonly revenge?: BinaryFlag;
  readonly totem?: BinaryFlag;
  readonly caster?: BinaryFlag;
}
