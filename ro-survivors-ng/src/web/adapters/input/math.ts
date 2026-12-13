import type { MoveIntent } from './types';

/** 對軸值套用死區。 */
export function deadzone(value: number, threshold = 0.2): number {
  const abs = Math.abs(value);
  if (abs < threshold) return 0;
  return ((abs - threshold) / (1 - threshold)) * Math.sign(value);
}

/** 把向量夾到單位圓內。 */
export function normalizeMove(x: number, y: number): MoveIntent {
  const len = Math.hypot(x, y);
  if (len <= 1) return { x, y };
  return { x: x / len, y: y / len };
}

/** 由搖桿起點與拖曳點計算移動意圖。 */
export function joystickVector(
  originX: number,
  originY: number,
  pointX: number,
  pointY: number,
  radius: number,
): MoveIntent {
  if (radius <= 0) return { x: 0, y: 0 };
  return normalizeMove((pointX - originX) / radius, (pointY - originY) / radius);
}

/** 由四方向按鍵計算移動意圖。 */
export function keyboardMove(
  keys: { up: boolean; down: boolean; left: boolean; right: boolean },
): MoveIntent {
  const x = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  const y = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
  return normalizeMove(x, y);
}

/** 雙指手勢產生的縮放及角度差，供相機更新使用。 */
export interface PinchIntent {
  /** 縮放增量（正 = 放大）。 */
  zoom: number;
  /** 旋轉增量（弧度）。 */
  rotate: number;
}

/** 由前後兩組雙指位置計算捏合縮放與旋轉增量。 */
export function pinchIntent(
  prevA: { x: number; y: number },
  prevB: { x: number; y: number },
  a: { x: number; y: number },
  b: { x: number; y: number },
): PinchIntent {
  const prevDist = Math.hypot(prevB.x - prevA.x, prevB.y - prevA.y);
  const dist = Math.hypot(b.x - a.x, b.y - a.y);
  const prevAngle = Math.atan2(prevB.y - prevA.y, prevB.x - prevA.x);
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const zoom = prevDist > 0 ? dist / prevDist : 1;
  return { zoom, rotate: angle - prevAngle };
}
