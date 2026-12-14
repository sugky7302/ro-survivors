import type { DifficultyPace } from './difficulty.constants';

/** 0 或 1 的布林開關旗標（與原版存檔相容）。 */
export type BinaryFlag = 0 | 1;

/** 完整難度設定結構（與 ro-survivors.difficulty.v1 JSON 相容）。 */
export interface DifficultyConfig {
  readonly count: number;
  readonly damage: number;
  readonly hp: number;
  readonly speed: number;
  readonly events: number;
  readonly pace?: DifficultyPace;
  readonly pick?: number;
  readonly autoSalvage?: BinaryFlag;
  readonly bank?: BinaryFlag;
  readonly easy?: BinaryFlag;
  readonly bossUp?: BinaryFlag;
  readonly revenge?: BinaryFlag;
  readonly totem?: BinaryFlag;
  readonly caster?: BinaryFlag;
}
