/** 連擊狀態（對應 bundle combo）。 */
export interface BattleComboState {
  readonly count: number;
  readonly tier: number;
  readonly timerMs: number;
  readonly maxTimerMs: number;
  readonly best: number;
  readonly expBonusMult: number;
  readonly dmgBonusMult: number;
}
