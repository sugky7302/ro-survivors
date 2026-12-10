/** 結算掉落輸入（本 feature 自行定義，不依賴 @pages）。
 *  對應 main-B5fPZH1M.js 的 `Rw(a,e)` 參數 `e` 的掉落欄位。 */
export interface LootGearEntry {
  readonly id: number;
  readonly quality?: number;
  readonly affixes?: readonly unknown[];
  readonly ilvl?: number;
  readonly affixPoolRules?: 1 | 2;
  readonly tier?: number;
  readonly src?: string;
  readonly unid?: boolean;
}

export interface RunLootInput {
  readonly lootGear: readonly LootGearEntry[];
  readonly lootCards: readonly number[];
  readonly lootJewels: readonly string[];
  readonly runBalls: readonly number[];
  readonly lootEggs: readonly number[];
}

export interface SettleRunOptions {
  /** 依物品 id 回傳卡片插槽數（原作 `ig(id, quality)`）。 */
  readonly slotsOf: (itemId: number) => number;
  /** 依寶石 key 回傳是否為 gem 色（原作 `na(key)?.color==="g"`）。 */
  readonly isGemJewel: (jewelKey: string) => boolean;
  /** 產生 uid（原作 `hC()`）。 */
  readonly makeUid: () => string;
}

export interface SettleRunResult {
  readonly stash: unknown;
  /** 寵物蛋 id 清單，交給寵物系統（原作 `z_`）。 */
  readonly petEggs: readonly number[];
}
