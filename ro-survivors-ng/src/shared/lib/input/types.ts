/** 輸入系統的型別定義。 */

/** 移動意圖。分量範圍 -1..1。 */
export interface MoveIntent {
  x: number;
  y: number;
}

/** 鏡頭意圖。 */
export interface CameraIntent {
  /** 連續旋轉軸（鍵盤 Q/E 與手把右搖桿，-1..1）；consumer 乘以 dt*speed。 */
  rotateAxis: number;
  /** 一次性旋轉量（右鍵拖曳、雙指，弧度）。 */
  rotateDelta: number;
  /** 縮放 log 倍率（滾輪、雙指）。 */
  zoomLog: number;
  /** 連續縮放軸（手把右搖桿上下，-1..1）；consumer 乘以 dt*speed。 */
  zoomAxis: number;
}

/** 聚合後的輸入意圖。 */
export interface InputIntent {
  move: MoveIntent;
  camera: CameraIntent;
  /** 單指輕點（不拖曳且 < 250ms）→ 點擊移動。一次性，讀取後清除。 */
  tap: { x: number; y: number } | null;
  pause: boolean;
  mute: boolean;
  confirm: boolean;
  /** 選單導航。 */
  menuNav: { x: number; y: number; confirm: boolean; back: boolean };
}

export const EMPTY_INPUT: InputIntent = {
  move: { x: 0, y: 0 },
  camera: { rotateAxis: 0, rotateDelta: 0, zoomLog: 0, zoomAxis: 0 },
  tap: null,
  pause: false,
  mute: false,
  confirm: false,
  menuNav: { x: 0, y: 0, confirm: false, back: false },
};

export interface InputSourceOptions {
  /** 是否啟用手把輪詢。預設 true。 */
  gamepadEnabled?: boolean;
}
