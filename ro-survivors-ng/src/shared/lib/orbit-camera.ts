/** 共用軌道鏡頭規則（目標值、指數平滑、zoomBy 的 log*1.1 與 0..1 夾限）。
 * 來源：main-B5fPZH1M.js `zoomBy` 與 soul_linker-JI7_ZzFw.js `XY`（@832841）。
 */

export interface OrbitCameraState {
  /** 目前方位角（弧度）。 */
  yaw: number;
  /** 目標方位角（弧度）。 */
  targetYaw: number;
  /** 目前縮放值（0 = 最遠、1 = 最近）。 */
  zoom: number;
  /** 目標縮放值。 */
  targetZoom: number;
}

export const ORBIT_CAMERA = {
  minZoom: 0,
  maxZoom: 1,
  /** 原作 `Math.log(e) * 1.1`。 */
  zoomLogScale: 1.1,
  /** 原作 `XY` 的平滑係數。 */
  smoothRate: 6,
  /** 右鍵拖曳 px → rad。 */
  yawDragSpeed: 0.005,
  /** Q/E 每秒弧度。 */
  yawKeySpeed: 1.3,
  /** 手把右搖桿上下縮放（原作 `-look.y*t*1.6`）。 */
  zoomKeySpeed: 1.6,
  /** 滾輪 sensitivity（`Math.exp(-deltaY * 0.001)`）。 */
  wheelSensitivity: 0.001,
} as const;

export function clampOrbitZoom(zoom: number): number {
  return Math.max(ORBIT_CAMERA.minZoom, Math.min(ORBIT_CAMERA.maxZoom, zoom));
}

/** 原作 `zoomBy(e)`：`targetZoom = clamp(targetZoom + Math.log(e)*1.1, 0, 1)`。 */
export function applyOrbitZoomFactor(targetZoom: number, factor: number): number {
  const safe = Math.max(0.01, factor);
  return clampOrbitZoom(targetZoom + Math.log(safe) * ORBIT_CAMERA.zoomLogScale);
}

/** 原作滾輪縮放：`zoomBy(Math.exp(-deltaY * 0.001))`。 */
export function applyOrbitWheelZoom(targetZoom: number, deltaY: number): number {
  return applyOrbitZoomFactor(targetZoom, Math.exp(-deltaY * ORBIT_CAMERA.wheelSensitivity));
}

/** 原作 `XY(dt)`：指數平滑趨近目標；方位角差 < 1e-4 時直接設成目標。 */
export function stepOrbitCamera(state: OrbitCameraState, dtSec: number): OrbitCameraState {
  const k = 1 - Math.exp(-Math.max(0, dtSec) * ORBIT_CAMERA.smoothRate);
  let yaw = state.yaw + (state.targetYaw - state.yaw) * k;
  if (Math.abs(state.targetYaw - yaw) < 1e-4) yaw = state.targetYaw;
  const zoom = clampOrbitZoom(state.zoom + (state.targetZoom - state.zoom) * k);
  return { ...state, yaw, zoom };
}

/** 右鍵拖曳旋轉（原作 `targetYaw -= dx * 0.005`）。 */
export function orbitYawDrag(targetYaw: number, dx: number): number {
  return targetYaw - dx * ORBIT_CAMERA.yawDragSpeed;
}

/** Q/E＋手把右搖桿旋轉增量（原作 `s = (q)-(e) - look.x; targetYaw += s*dt*1.3`）。 */
export function orbitQeYawDelta(q: boolean, e: boolean, lookX: number, dtSec: number): number {
  return ((q ? 1 : 0) - (e ? 1 : 0) - lookX) * dtSec * ORBIT_CAMERA.yawKeySpeed;
}

/** 依鏡頭方位角旋轉移動方向（原作 soul_linker `eN`），讓「上」永遠是畫面上方。 */
export function orbitMoveByYaw(moveX: number, moveY: number, yaw: number): { x: number; y: number } {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return { x: moveX * c + moveY * s, y: -moveX * s + moveY * c };
}
