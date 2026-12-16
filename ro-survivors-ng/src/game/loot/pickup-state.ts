import type { BattlePickupKind } from '../events/loot';
import type { GearInstance } from '../inventory/account-stash';

export const BattleGemIcon = {
  GemBlue: 'gem_blue',
  GemYellow: 'gem_yellow',
  GemRed: 'gem_red',
} as const;

/** 標示經驗結晶掉落時使用的圖示。 */
export type BattleGemIcon = (typeof BattleGemIcon)[keyof typeof BattleGemIcon];

/** 地面掉落物與互動點狀態。 */
export interface BattlePickupState {
  readonly id: number;
  readonly kind: BattlePickupKind;
  readonly x: number;
  readonly y: number;
  readonly value: number;
  readonly gemIcon?: BattleGemIcon;
  readonly itemId?: number;
  readonly quality?: number;
  readonly jewelKey?: string;
  readonly ballIndex?: number;
  readonly cost?: number;
  /** 詛咒寶箱：畫面可用來換色或加框。 */
  readonly cursed?: boolean;
  readonly magnetizing: boolean;
  readonly petCarried?: boolean;
}

/** 本局累積戰利品帳本。 */
export interface BattleLootLedger {
  readonly zeny: number;
  readonly kafra: number;
  readonly chestsOpened: number;
  /** 已接受的祭壇詛咒。舊資料省略。 */
  readonly altarCurses?: readonly string[];
  readonly gear: readonly GearInstance[];
  readonly cards: readonly number[];
  readonly eggs: readonly number[];
  readonly jewels: readonly string[];
  readonly balls: readonly number[];
  readonly mvpsDefeated: readonly string[];
}

/** 供場景依單局時間繪製販賣機落地進度和可用範圍。 */
export interface BattleVendingState {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly ageMs: number;
  readonly fallProgress: number;
  readonly remainingMs: number;
}
