import { deadzone, normalizeMove } from './math';
import type { CameraIntent, MoveIntent } from './types';

/** 手把左搖桿（axes[0]=x，axes[1]=y）→ 移動意圖。 */
export function gamepadMove(axes: readonly number[]): MoveIntent {
  const x = deadzone(axes[0] ?? 0);
  const y = deadzone(axes[1] ?? 0);
  return normalizeMove(x, y);
}

/** 手把右搖桿（axes[2]=x，axes[3]=y）→ 鏡頭連續旋轉軸（原作 `-look.x`）。 */
export function gamepadCamera(axes: readonly number[]): CameraIntent {
  const x = deadzone(axes[2] ?? 0);
  return { rotateAxis: -x, rotateDelta: 0, zoomLog: 0 };
}
