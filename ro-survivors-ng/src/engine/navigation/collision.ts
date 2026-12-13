/** 儲存逐格通行狀態。查詢座標以單格為單位。 */
export interface WalkMask {
  /** 寬度（格數）。 */
  width: number;
  /** 高度（格數）。 */
  height: number;
  /** 逐格資料，長度為 width * height。非零表示可行走。 */
  cells: Uint8Array;
}

/** 查詢某世界座標是否可行走。超出範圍視為不可行走。 */
export function isWalkable(mask: WalkMask, x: number, y: number): boolean {
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  if (cx < 0 || cy < 0 || cx >= mask.width || cy >= mask.height) return false;
  return mask.cells[cy * mask.width + cx] !== 0;
}

/** 表示遮罩範圍內的連續格座標。 */
export interface Point {
  x: number;
  y: number;
}

/** 把座標夾回遮罩範圍內。 */
export function clampToBounds(mask: WalkMask, x: number, y: number): Point {
  return {
    x: Math.min(mask.width - 1, Math.max(0, x)),
    y: Math.min(mask.height - 1, Math.max(0, y)),
  };
}
