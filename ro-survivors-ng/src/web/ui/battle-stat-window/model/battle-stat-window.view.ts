/**
 * 戰鬥中角色資訊視窗的顯示資料（使用者 2026-12-08）。
 * 由戰鬥頁以 `widgets/battle-arena/model/battle-stat-breakdown` 算出四欄後轉成這份 view，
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

/** 攻擊速度（ASPD）列的四欄顯示值；`base + gear + run === total`。 */
export interface BattleAttackSpeedRowView {
  /** 角色自帶的 ASPD 與每秒次數，例如「190（5 次/s）」。 */
  readonly base: string;
  /** 裝備造成的 ASPD 差值，例如「+3」。 */
  readonly gear: string;
  /** 局內加成造成的 ASPD 差值。 */
  readonly run: string;
  /** 戰鬥實際使用的 ASPD 與每秒次數。 */
  readonly total: string;
  /** 裝備差值是否為負（顯示紅色）。 */
  readonly gearNegative?: boolean;
  /** 局內差值是否為負（顯示紅色）。 */
  readonly runNegative?: boolean;
}

/** 角色資訊視窗的完整顯示資料。 */
export interface BattleStatWindowView {
  /** 依技能槽順序列出詠唱、固定動作與冷卻秒數。 */
  readonly timings?: readonly { readonly id: string; readonly name: string; readonly seconds: readonly string[] }[];
  readonly rows: readonly BattleStatRowView[];
  /** 依加算、乘算與最終實值的順序列出全域傷害來源。 */
  readonly damageSources?: readonly { readonly label: string; readonly value: string }[];
  /** 攻擊速度（ASPD）列，沒有普攻槽時省略。 */
  readonly attackSpeed?: BattleAttackSpeedRowView;
  /** 不分來源相加的實際速度與機率分布。 */
  readonly metrics?: readonly { readonly label: string; readonly value: string }[];
  /** 角色名稱與職業，顯示在視窗副標。 */
  readonly characterName: string;
  readonly jobLabel: string;
  /** 局內等級，顯示在副標。 */
  readonly level: number;
}
