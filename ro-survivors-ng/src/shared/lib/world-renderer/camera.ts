/** 相機狀態與純規則。 */

export interface CameraState {
  /** 繞目標的方位角（弧度）。 */
  angle: number;
  /** 縮放倍率。1 = 最遠，越大越貼近目標。 */
  zoom: number;
  /** 目標點（世界座標）。 */
  targetX: number;
  targetY: number;
  /** 俯仰角（弧度）。0 = 俯視，越大越平。 */
  pitch?: number;
}

export const CAMERA_LIMITS = {
  minZoom: 1,
  maxZoom: 3,
  defaultZoom: 1,
  minPitch: 0.1,
  maxPitch: 1.2,
  defaultPitch: 0.9,
} as const;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function clampZoom(zoom: number): number {
  return clamp(zoom, CAMERA_LIMITS.minZoom, CAMERA_LIMITS.maxZoom);
}

export function clampPitch(pitch: number): number {
  return clamp(pitch, CAMERA_LIMITS.minPitch, CAMERA_LIMITS.maxPitch);
}

/** 把角度包回 [0, 2π)。 */
export function wrapAngle(angle: number): number {
  const full = Math.PI * 2;
  return ((angle % full) + full) % full;
}

/** 依增量縮放，並夾回合法範圍。 */
export function zoomBy(state: CameraState, delta: number): CameraState {
  return { ...state, zoom: clampZoom(state.zoom + delta) };
}

/** 依增量旋轉，並包回 [0, 2π)。 */
export function rotateBy(state: CameraState, delta: number): CameraState {
  return { ...state, angle: wrapAngle(state.angle + delta) };
}
