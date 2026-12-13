import { deadzone, normalizeMove } from './math';
import type { CameraIntent, MoveIntent } from './types';

/** 手把右搖桿死區閾值（原作 `Mc = .2`）。 */
export const GAMEPAD_RIGHT_STICK_DEADZONE = 0.2;

/** 原作 `C2 = a => Math.abs(a) < Mc ? 0 : a`：死區內歸零，不重新縮放。 */
export function stickAxis(value: number): number {
  return Math.abs(value) < GAMEPAD_RIGHT_STICK_DEADZONE ? 0 : value;
}

/** 手把左搖桿（axes[0]=x，axes[1]=y）→ 移動意圖。 */
export function gamepadMove(axes: readonly number[]): MoveIntent {
  const x = deadzone(axes[0] ?? 0);
  const y = deadzone(axes[1] ?? 0);
  return normalizeMove(x, y);
}

/**
 * 手把鏡頭意圖。
 * 來源 main-B5fPZH1M.js `PT()`（@247084）：
 * - `look.x = C2(axes[2]) + (bs[5]?1:0) - (bs[4]?1:0)`（RB=button 5、LB=button 4）。
 * - `look.y = C2(axes[3])`。
 * 消費端：`s = (q)-(e) - look.x; targetYaw += s*dt*1.3`、`zoomBy(exp(-look.y*dt*1.6))`。
 */
export function gamepadCamera(
  axes: readonly number[],
  buttons: readonly { pressed: boolean }[] = [],
): CameraIntent {
  const stickX = stickAxis(axes[2] ?? 0);
  const stickY = stickAxis(axes[3] ?? 0);
  const rb = buttons[5]?.pressed ?? false;
  const lb = buttons[4]?.pressed ?? false;
  // `rotateAxis = -look.x = -stickX - RB + LB`。
  return {
    rotateAxis: -stickX - (rb ? 1 : 0) + (lb ? 1 : 0),
    rotateDelta: 0,
    zoomLog: 0,
    zoomAxis: -stickY,
  };
}
