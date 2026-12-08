/**
 * 戰鬥中角色資訊視窗的顯示資料（使用者 2026-12-08）。
 * 由戰鬥頁以 `pages/battle/model/battle-stat-breakdown` 算出四欄後轉成這份 view，
 * widget 只負責排版與翻譯，不重算任何數值。
 */

/** 一列的顯示資料：四個整數欄位，`base + gear + run === total`。 */
export interface BattleStatRowView {
  /** 語言 key 的最後一段（`battle.stats.<key>`）。 */
  readonly key: string;
  readonly base: number;
  readonly gear: number;
  readonly run: number;
  readonly total: number;
  /** `percent` 的數字後面加 `%`。 */
  readonly unit: 'flat' | 'percent';
}

/** 角色資訊視窗的完整顯示資料。 */
export interface BattleStatWindowView {
  readonly rows: readonly BattleStatRowView[];
  /** 不分來源相加的實際速度與機率分布。 */
  readonly metrics?: readonly { readonly label: string; readonly value: string }[];
  /** 角色名稱與職業，顯示在視窗副標。 */
  readonly characterName: string;
  readonly jobLabel: string;
  /** 局內等級，顯示在副標。 */
  readonly level: number;
}
