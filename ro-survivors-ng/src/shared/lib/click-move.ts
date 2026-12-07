/** 共用點擊移動規則（原作 main-B5fPZH1M.js `qT` 的按住跟隨）。 */

/** 原作 `mN=.12`：按住滑鼠左鍵重新取點的間隔（秒）。 */
export const MOUSE_FOLLOW_INTERVAL = 0.12;

/** 原作 `qT.update` 的按住跟隨倒數（`followIn-=e; followIn<=0 → followIn=mN, go()`）。 */
export function stepMouseFollow(
  accum: number,
  dtSec: number,
  interval: number = MOUSE_FOLLOW_INTERVAL,
): { accum: number; refire: boolean } {
  const next = accum - Math.max(0, dtSec);
  if (next <= 0) return { accum: interval, refire: true };
  return { accum: next, refire: false };
}
