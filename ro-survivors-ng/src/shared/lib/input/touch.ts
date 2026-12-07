import { joystickVector, pinchIntent } from './math';
import type { MoveIntent } from './types';

export interface TouchPoint {
  x: number;
  y: number;
}

/** 由搖桿起點與拖曳點計算移動意圖（單指）。 */
export function touchJoystickIntent(
  origin: TouchPoint,
  point: TouchPoint,
  radius: number,
): MoveIntent {
  return joystickVector(origin.x, origin.y, point.x, point.y, radius);
}

/** 由前後兩組雙指位置計算鏡頭意圖（雙指）。 */
export function touchPinchIntent(
  prevA: TouchPoint,
  prevB: TouchPoint,
  a: TouchPoint,
  b: TouchPoint,
): { readonly zoomLog: number; readonly rotateDelta: number } {
  const pinch = pinchIntent(prevA, prevB, a, b);
  return { zoomLog: Math.log(Math.max(0.01, pinch.zoom)), rotateDelta: pinch.rotate };
}
