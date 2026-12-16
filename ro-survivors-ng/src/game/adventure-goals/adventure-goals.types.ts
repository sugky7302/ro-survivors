/** 冒險目標：一個入口只追蹤一個目標，來源都是既有的怪物掉落、討伐數或區域成就。 */
export type AdventureGoal =
  | { readonly kind: 'card'; readonly id: number }
  | { readonly kind: 'cosmetic'; readonly id: number };

/** 目標的取得方式。討伐與成就有計數，掉落只有「已取得／未取得」。 */
export const GOAL_SOURCES = ['cardDrop', 'gearDrop', 'kills', 'achievement'] as const;
export type GoalSource = (typeof GOAL_SOURCES)[number];

/** 該入口可以追蹤的目標及其來源魔物。 */
export interface GoalCandidate {
  readonly goal: AdventureGoal;
  readonly source: GoalSource;
  /** 掉落或討伐的來源魔物，成就目標沒有。 */
  readonly monsters: readonly string[];
}

/** 計算進度所需的帳號資料，由呼叫端從存檔讀入。 */
export interface GoalAccount {
  readonly cards: Readonly<Record<number, number>>;
  /** 已嵌入裝備的卡片也算已取得。 */
  readonly socketedCards: readonly number[];
  readonly ownedCosmetics: readonly number[];
  readonly kills: Readonly<Record<string, number>>;
}

/** 一個目標的目前進度。 */
export interface GoalProgress {
  readonly goal: AdventureGoal;
  readonly source: GoalSource;
  /** 名稱的語系鍵（卡片為卡片名稱，造型為外觀名稱）。 */
  readonly nameKey: string;
  readonly current: number;
  readonly target: number;
  readonly done: boolean;
}
