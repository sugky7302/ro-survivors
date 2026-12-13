/** 以世界座標指定透視相機的追蹤目標和軌道角度。 */
export interface CameraState {
  /** 繞目標的方位角（弧度）。 */
  angle: number;
  /** 縮放倍率。1 = 最遠，越大越貼近目標。 */
  zoom: number;
  /** 目標點（世界座標 X）。 */
  targetX: number;
  /** 目標點（世界座標 Z）。 */
  targetY: number;
  /** 俯仰角（弧度）。0 = 俯視，越大越平。 */
  pitch?: number;
  /** 目標點的地面高度（世界座標 Y），缺省 0。 */
  groundY?: number;
}

export const CAMERA_LIMITS = {
  minZoom: 1,
  maxZoom: 3,
  defaultZoom: 1,
  minPitch: 0.2,
  maxPitch: 1.3,
  /** 預設俯角 58°，與原作一致（來源：my-ro-survivors 對照 soul_linker bundle）。 */
  defaultPitch: (58 * Math.PI) / 180,
  /** 相機環繞半徑（世界單位）。來源：`q2=1100`。 */
  orbit: 1100,
  /** 鏡頭焦點高度（世界單位）。 */
  focusHeight: 45,
} as const;

/** 限制鏡頭參數，保留合法範圍內的原值。 */
function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** 限制縮放倍率，避免鏡頭過近或過遠。 */
export function clampZoom(zoom: number): number {
  return clamp(zoom, CAMERA_LIMITS.minZoom, CAMERA_LIMITS.maxZoom);
}

/** 限制俯角，讓目標維持在可視範圍內。 */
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
