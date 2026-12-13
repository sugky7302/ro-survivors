import { pinchIntent } from './math';
import type { MoveIntent } from './types';

/** 使用瀏覽器視窗的 CSS 像素表示單一觸點。 */
export interface TouchPoint {
  x: number;
  y: number;
}

/** 原作 soul_linker `const nh=56, ES=250, vN=12`。 */
export const TOUCH = {
  /** 搖桿底座半徑（px）。 */
  joystickRadius: 56,
  /** 搖桿死區比例（原作 `r < .18` 歸零）。 */
  joystickDeadzone: 0.18,
  /** 輕點判定上限（ms）。 */
  tapMaxMs: 250,
  /** 拖曳距離門檻（px），超過才視為拖曳並立即顯示搖桿。 */
  dragThresholdPx: 12,
} as const;

/** 由搖桿起點與拖曳點計算移動意圖（單指）。 */
export function touchJoystickIntent(
  origin: TouchPoint,
  point: TouchPoint,
  radius: number = TOUCH.joystickRadius,
  deadzone: number = TOUCH.joystickDeadzone,
): MoveIntent {
  const dx = point.x - origin.x;
  const dy = point.y - origin.y;
  const dist = Math.hypot(dx, dy);
  const r = Math.min(1, dist / radius);
  if (r < deadzone) return { x: 0, y: 0 };
  const inv = 1 / (dist || 1);
  return { x: dx * inv * r, y: dy * inv * r };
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
