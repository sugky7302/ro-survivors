import type { ForgeQuality } from '../equipment/forge.constants';

export const BattleDebugStat = {
  Str: 'str',
  Agi: 'agi',
  Vit: 'vit',
  Int: 'int',
  Dex: 'dex',
  Luk: 'luk',
} as const;

/** 指令處理器接受的屬性名稱。 */
export type BattleDebugStat = (typeof BattleDebugStat)[keyof typeof BattleDebugStat];

/** 通過參數驗證後交給當前戰鬥的指令。 */
export type BattleDebugCommand =
  | { readonly kind: 'hp' | 'god' | 'kill' | 'boss' | 'levelup' | 'chest' }
  | { readonly kind: 'lv' | 'exp' | 'zeny' | 'time' | 'speed' | 'crit' | 'double' | 'card'; readonly amount: number }
  | { readonly kind: 'spawn'; readonly id: string; readonly count: number; readonly variant?: 'elite' | 'boss' }
  | { readonly kind: 'skill'; readonly id: string; readonly level: number }
  | { readonly kind: 'item'; readonly id: number; readonly count: number; readonly quality?: ForgeQuality; readonly knownMaterial?: true }
  | { readonly kind: 'stat'; readonly stat: BattleDebugStat; readonly amount: number };
