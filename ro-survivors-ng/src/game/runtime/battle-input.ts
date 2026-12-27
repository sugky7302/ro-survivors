import type { WalkCellGeometry, WalkGrid } from '@engine';

/** 戰鬥模擬生命週期狀態。 */
export const BattlePhase = {
  Running: 'running',
  Paused: 'paused',
  Picker: 'picker',
  Victory: 'victory',
  Defeat: 'defeat',
} as const;
/** 由 BattlePhase 常數取得可用值。 */
export type BattlePhase = (typeof BattlePhase)[keyof typeof BattlePhase];

/** 單步更新輸入（由鍵盤／搖桿／觸控轉換，數值範圍 [-1, 1]）。 */
export interface BattleInput {
  readonly signature?: boolean;
  readonly moveX: number;
  readonly moveY: number;
  /** 點擊移動在此步內可前進的最遠距離。 */
  readonly waypointDistance?: number;
  /** 選用：手動瞄準方向（單位向量），未提供時自動鎖定最近敵人或朝向移動方向。 */
  readonly aimX?: number;
  readonly aimY?: number;
  /** 選用：觸發手動開啟累積升級（Bank）選單。 */
  readonly openBank?: boolean;
}

/** 地圖邊界與可行走查詢（純函式介面，避免依賴 DOM / Canvas / Three.js）。 */
export interface BattleMapBounds {
  readonly width: number;
  readonly height: number;
  readonly spawnX: number;
  readonly spawnY: number;
  readonly isWalkable?: (x: number, y: number) => boolean;
  readonly walkCells?: WalkCellGeometry;
  /** 已載入的地形遮罩。追蹤流場與點地尋路共用這份資料。 */
  readonly walkGrid?: WalkGrid;
}
