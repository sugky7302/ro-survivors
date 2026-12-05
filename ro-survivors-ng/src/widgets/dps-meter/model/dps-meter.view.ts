/** DPS 計量表的 view 型別（本 widget 自行定義，不匯入 @pages）。 */
export interface DpsEntryView {
  /** 技能名稱 key（西班牙文原文）。 */
  readonly skillKey: string;
  readonly damage: number;
  readonly ratio: number;
}

export interface DpsView {
  readonly entries: readonly DpsEntryView[];
  readonly totalDamage: number;
}
