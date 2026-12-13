/** DPS 計量表的 view 型別（本 widget 自行定義，不匯入 @pages）。 */
export interface DpsEntryView {
  /** 唯識別鍵（例如 `skillId|part`，未提供時回退 `skillKey`）。 */
  readonly key?: string;
  /** 技能名稱 key（西班牙文原文）。 */
  readonly skillKey: string;
  /** 次要命中／觸發類型（未提供或為一般命中時不顯示字尾）。 */
  readonly part?: string;
  /** 是否為基本武器攻擊（影響原作 `Cono` 隱藏規則）。 */
  readonly isBasic?: boolean;
  readonly damage: number;
  /** 該來源自首次造成傷害起的每秒傷害（原作 `s.total / Math.max(1, time - s.since)`）。 */
  readonly dps?: number;
  /** 該來源單次最高傷害（原作 `dmgMax` / `Golpe más alto`）。 */
  readonly maxHit?: number;
  /** 首次造成傷害的戰鬥秒數（原作 `dmgSince` / `Hace daño desde`）。 */
  readonly sinceSec?: number;
  /** 占總傷害比例（0..1）。 */
  readonly ratio: number;
}

/** 依同一戰鬥時鐘顯示傷害排名與總計。 */
export interface DpsView {
  readonly entries: readonly DpsEntryView[];
  readonly totalDamage: number;
  /** 總傷害除以 HUD 顯示的經過秒數。第一秒完成前為零。 */
  readonly totalDps?: number;
  /** 本局經過秒數（供計算或顯示基準）。 */
  readonly elapsedSec?: number;
}
