/** 輸入系統的型別定義。 */

/** 移動意圖。分量範圍 -1..1。 */
export interface MoveIntent {
  x: number;
  y: number;
}

/** 鏡頭意圖。rotate 為方位角增量，zoom 為縮放增量。 */
export interface CameraIntent {
  rotate: number;
  zoom: number;
}

/** 聚合後的輸入意圖。 */
export interface InputIntent {
  move: MoveIntent;
  camera: CameraIntent;
  pause: boolean;
  mute: boolean;
  confirm: boolean;
  /** 選單導航。 */
  menuNav: { x: number; y: number; confirm: boolean; back: boolean };
}

export const EMPTY_INPUT: InputIntent = {
  move: { x: 0, y: 0 },
  camera: { rotate: 0, zoom: 0 },
  pause: false,
  mute: false,
  confirm: false,
  menuNav: { x: 0, y: 0, confirm: false, back: false },
};

export interface InputSourceOptions {
  /** 是否啟用手把輪詢。預設 true。 */
  gamepadEnabled?: boolean;
}
