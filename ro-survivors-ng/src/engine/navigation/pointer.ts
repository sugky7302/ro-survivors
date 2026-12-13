/** 原作 `mN=.12`：按住滑鼠左鍵重新取點的間隔（秒）。 */
export const MOUSE_FOLLOW_INTERVAL = 0.12;

/** 依經過秒數更新按住跟隨倒數。每次最多要求重新取點一次。 */
export function stepMouseFollow(
  accum: number,
  dtSec: number,
  interval: number = MOUSE_FOLLOW_INTERVAL,
): { accum: number; refire: boolean } {
  const next = accum - Math.max(0, dtSec);
  if (next <= 0) return { accum: interval, refire: true };
  return { accum: next, refire: false };
}

/** 依鏡頭方位角旋轉移動方向（原作 soul_linker `eN`），讓「上」永遠是畫面上方。 */
export function orbitMoveByYaw(moveX: number, moveY: number, yaw: number): { x: number; y: number } {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return { x: moveX * c + moveY * s, y: -moveX * s + moveY * c };
}
