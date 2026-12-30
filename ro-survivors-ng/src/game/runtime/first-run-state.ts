/** 以戰況顯示的整數毫秒判斷轉職時機，避免面板暫停後仍差不到一毫秒。 */
export function isNovicePromotionTime(elapsedMs: number): boolean {
  return Math.round(elapsedMs) >= 50_000;
}

/** 首場原野的短期狀態。只由新局初始化，不移植到其他地圖或舊存檔。 */
export interface FirstRun {
  readonly core: string;
  readonly manual: boolean;
  readonly demo: boolean;
  novice?: boolean;
  introducedPack?: boolean;
  promotedAt?: number;
  gems: number;
  charge: number;
  capacity: number;
  casts: number;
  introduced: boolean;
  jumps: number;
  waves: number;
  contactAt?: number;
  nextWave?: number;
  disperseAt?: number;
  /** 舊版試玩首群入鏡時延後核心的自動施放，讓玩家有時間看見敵群。 */
  openingUntil?: number;
  bossId?: number;
  bossDown?: boolean;
  bossJump?: number;
  prize?: number;
  burst?: { x: number; y: number; at: number; hits: number; kills: number };

  landing?: { x: number; y: number; at: number; radius: number };
  feedback?: { key: string; until: number; value: number };
}
