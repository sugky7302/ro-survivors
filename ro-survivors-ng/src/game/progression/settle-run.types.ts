/** 結算掉落輸入（不含頁面及儲存依賴）。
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

/** 原始掉落事件中的物品與節慶收集品。 */
export interface RunLootInput {
  readonly lootGear: readonly LootGearEntry[];
  readonly lootCards: readonly number[];
  readonly lootJewels: readonly string[];
  readonly runBalls: readonly number[];
  readonly lootEggs: readonly number[];
}

/** 由呼叫端提供插槽、寶石及裝備識別碼規則。 */
export interface SettleRunOptions {
  /** 依物品 id 回傳卡片插槽數（原作 `ig(id, quality)`）。 */
  readonly slotsOf: (itemId: number) => number;
  /** 依寶石 key 回傳是否為 gem 色（原作 `na(key)?.color==="g"`）。 */
  readonly isGemJewel: (jewelKey: string) => boolean;
  /** 產生 uid（原作 `hC()`）。 */
  readonly makeUid: () => string;
}

/** 交由帳號與寵物系統分別保存的結算結果。 */
export interface SettleRunResult {
  readonly stash: import('../inventory/account-stash').AccountStash;
  /** 寵物蛋 id 清單，交給寵物系統（原作 `z_`）。 */
  readonly petEggs: readonly number[];
}
