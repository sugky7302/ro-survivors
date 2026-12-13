/** 無盡之塔戰鬥即時狀態（對應 bundle Xz）。 */
export interface BattleEndlessState {
  readonly floor: number;
  readonly maxFloor: number;
  /** 原作 `endless.floors`（Xz `get floors(){return this.preset!==null}`）：null=無盡波次模式，number=樓層模式的下一樓層。 */
  readonly floorsNext: number | null;
  readonly block: number;
  readonly themeId: string;
  readonly state: 'intro' | 'fight' | 'rest' | 'pick' | 'done';
  readonly timeLeftMs: number;
  readonly floorDurationMs: number;
  readonly score: number;
  readonly floorScore: number;
  readonly quota: number;
  readonly combo: number;
  readonly bestCombo: number;
  readonly comboMult: number;
  readonly comboLeftMs: number;
  readonly pointsEarned: number;
  readonly clearedFloors: number;
  readonly highestClearedFloor: number;
  readonly isMvpFloor: boolean;
  readonly failedReason?: 'boss' | 'quota';
  readonly announcementKey?: string;
  readonly announcementArgs?: Readonly<Record<string, string | number>>;
}

/** 無盡之塔結算摘要。 */
export interface BattleEndlessSummary {
  readonly startFloor: number;
  readonly highestClearedFloor: number;
  /** 原作 `endless.floors`：null=無盡波次模式（結算顯示分數/最佳連擊），number=樓層模式（結算顯示「繼續下一層」）。 */
  readonly floorsNext: number | null;
  /** 原作 `Gg(a).bestWave`：`clearedFloors > 0 ? startFloor + clearedFloors - 1 : 0`。 */
  readonly bestWave?: number;
  readonly clearedFloors: number;
  readonly score: number;
  readonly pointsEarned: number;
  readonly bestCombo: number;
  readonly bloodSavageUnlocked: boolean;
  readonly failedReason?: 'boss' | 'quota';
}
