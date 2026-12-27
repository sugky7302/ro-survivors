/** 首場原野的短期狀態。只由新局初始化，不移植到其他地圖或舊存檔。 */
export interface FirstRun {
  readonly core: string;
  readonly manual: boolean;
  gems: number;
  charge: number;
  capacity: number;
  casts: number;
  introduced: boolean;
  jumps: number;
  landing?: { x: number; y: number; at: number; radius: number };
  feedback?: { key: string; until: number; value: number };
}
