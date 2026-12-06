/**
 * 普隆德拉廣場鏡頭參數與純計算規則。
 * 來源：ro-survivors-frontend-2026-12-02/build/soul_linker-JI7_ZzFw.js（$p、EE、Vt、PE、QH、TE、ZH、XY、setView）
 * 與 main-B5fPZH1M.js（大廳建構子 `ut.targetZoom = Math.max(ut.targetZoom, .3)`、`zoomBy`、滾輪與滑鼠右鍵拖曳）。
 */

export interface PlazaCameraState {
  /** 目前方位角（弧度）。 */
  yaw: number;
  /** 目標方位角（弧度）。 */
  targetYaw: number;
  /** 目前縮放值（0 = 最遠、1 = 最近）。 */
  zoom: number;
  /** 目標縮放值（0 = 最遠、1 = 最近）。 */
  targetZoom: number;
}

export interface PlazaCameraPose {
  readonly fov: number;
  readonly aspect: number;
  readonly near: number;
  readonly far: number;
  readonly pitch: number;
  readonly orbit: number;
  readonly eye: { readonly x: number; readonly y: number; readonly z: number };
  readonly lookAt: { readonly x: number; readonly y: number; readonly z: number };
}

/** 原作廣場鏡頭常數。 */
export const PLAZA_CAMERA = {
  /** 最遠（zoom = 0）參考距離與俯角。 */
  farDist: 1250,
  farPitch: (58 * Math.PI) / 180,
  /** 最近（zoom = 1）參考距離（5 × 60）與俯角。 */
  nearDist: 300,
  nearPitch: (14 * Math.PI) / 180,
  /** 縮放範圍與廣場預設縮放。 */
  minZoom: 0,
  maxZoom: 1,
  defaultZoom: 0.3,
  /** FOV 由遠景望遠（10°）平滑過渡到近景（45°）。 */
  fovMin: 10,
  fovMax: 45,
  fovSplit: 0.7,
  /** 焦點抬升基準（Hs = 60）與直向螢幕補償次方（CG = 0.75）。 */
  focusBase: 60,
  portraitPower: 0.75,
  /** 滾輪與縮放平滑係數。 */
  wheelSensitivity: 0.001,
  zoomLogScale: 1.1,
  smoothRate: 6,
  /** 旋轉靈敏度（右鍵拖曳 px → rad，Q/E 每秒弧度）。 */
  yawDragSpeed: 0.005,
  yawKeySpeed: 1.3,
  /** 相機最低離地高度與遠裁面。 */
  minEyeClearance: 40,
  farPlane: 30000,
} as const;

export function clampPlazaZoom(zoom: number): number {
  return Math.max(PLAZA_CAMERA.minZoom, Math.min(PLAZA_CAMERA.maxZoom, zoom));
}

export function createPlazaCamera(zoom: number = PLAZA_CAMERA.defaultZoom): PlazaCameraState {
  const clamped = clampPlazaZoom(zoom);
  return { yaw: 0, targetYaw: 0, zoom: clamped, targetZoom: clamped };
}

/** 原作 `PE(t)`：依縮放值計算 45° 基準下的等價鏡頭距離。 */
export function plazaCameraDistance(zoom: number): number {
  const z = clampPlazaZoom(zoom);
  return PLAZA_CAMERA.farDist * Math.pow(PLAZA_CAMERA.nearDist / PLAZA_CAMERA.farDist, z);
}

/** 原作 `QH(t)`：依縮放值計算俯仰角（弧度）。 */
export function plazaCameraPitch(zoom: number): number {
  const z = clampPlazaZoom(zoom);
  const eased = Math.pow(z, 1.4);
  return PLAZA_CAMERA.farPitch + (PLAZA_CAMERA.nearPitch - PLAZA_CAMERA.farPitch) * eased;
}

/** 原作 `TE(t)`：依縮放值計算垂直視野角（度）。 */
export function plazaCameraFov(zoom: number): number {
  const t = Math.max(0, Math.min(1, clampPlazaZoom(zoom) / PLAZA_CAMERA.fovSplit));
  return PLAZA_CAMERA.fovMin + (PLAZA_CAMERA.fovMax - PLAZA_CAMERA.fovMin) * t * t * (3 - 2 * t);
}

/** 原作 `ZH(t)` 搭配直向螢幕補償：保持焦點處螢幕比例一致的實際軌道半徑。 */
export function plazaCameraOrbit(zoom: number, viewportWidth: number, viewportHeight: number): number {
  const z = clampPlazaZoom(zoom);
  const width = Math.max(1, viewportWidth);
  const height = Math.max(1, viewportHeight);
  const portrait = height > width ? Math.pow(height / width, PLAZA_CAMERA.portraitPower) : 1;
  const aspectScale = 1 + (portrait - 1) * (1 - z);
  const fovRad = (plazaCameraFov(z) * Math.PI) / 360;
  const refRad = (PLAZA_CAMERA.fovMax * Math.PI) / 360;
  return plazaCameraDistance(z) * (Math.tan(refRad) / Math.tan(fovRad)) * aspectScale;
}

/** 原作 `zoomBy(e)`：`ut.targetZoom = clamp(ut.targetZoom + Math.log(e) * 1.1, 0, 1)`。 */
export function applyPlazaZoomFactor(targetZoom: number, factor: number): number {
  const safe = Math.max(0.01, factor);
  return clampPlazaZoom(targetZoom + Math.log(safe) * PLAZA_CAMERA.zoomLogScale);
}

/** 原作滾輪縮放：`this.zoomBy(Math.exp(-event.deltaY * 0.001))`。 */
export function applyPlazaWheelZoom(targetZoom: number, deltaY: number): number {
  return applyPlazaZoomFactor(targetZoom, Math.exp(-deltaY * PLAZA_CAMERA.wheelSensitivity));
}

/** 原作 `XY(dt)`：指數平滑趨近目標方位角與縮放。 */
export function stepPlazaCamera(state: PlazaCameraState, dtSec: number): PlazaCameraState {
  const k = 1 - Math.exp(-Math.max(0, dtSec) * PLAZA_CAMERA.smoothRate);
  let yaw = state.yaw + (state.targetYaw - state.yaw) * k;
  if (Math.abs(state.targetYaw - yaw) < 1e-4) yaw = state.targetYaw;
  const zoom = clampPlazaZoom(state.zoom + (state.targetZoom - state.zoom) * k);
  return { ...state, yaw, zoom };
}

/** 原作 `JY(moveX, moveY)`：依鏡頭方位角把螢幕方向移動轉為世界平面向量。 */
export function rotateMoveByYaw(moveX: number, moveY: number, yaw: number): { x: number; y: number } {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return { x: moveX * c + moveY * s, y: -moveX * s + moveY * c };
}

/** 依原作 `setView` 計算完整 Three.js 相機姿態。 */
export function computePlazaCameraPose(
  state: PlazaCameraState,
  targetX: number,
  targetZ: number,
  groundY: number,
  viewportWidth: number,
  viewportHeight: number,
  heightAt: (x: number, z: number) => number = () => 0,
): PlazaCameraPose {
  const width = Math.max(1, viewportWidth);
  const height = Math.max(1, viewportHeight);
  const pitch = plazaCameraPitch(state.zoom);
  const fov = plazaCameraFov(state.zoom);
  const orbit = plazaCameraOrbit(state.zoom, width, height);
  const focusY = groundY + (0.4 + 0.9 * (1 - pitch / (Math.PI / 2))) * PLAZA_CAMERA.focusBase;
  const sinYaw = Math.sin(state.yaw);
  const cosYaw = Math.cos(state.yaw);
  const horizontal = Math.cos(pitch) * orbit;
  const eyeX = targetX + sinYaw * horizontal;
  const eyeZ = targetZ + cosYaw * horizontal;
  const minEyeY = heightAt(eyeX, eyeZ) + PLAZA_CAMERA.minEyeClearance;
  const eyeY = Math.max(minEyeY, focusY + Math.sin(pitch) * orbit);
  const near = Math.max(4, (orbit - 1500) * 0.3);
  return {
    fov,
    aspect: width / height,
    near,
    far: PLAZA_CAMERA.farPlane,
    pitch,
    orbit,
    eye: { x: eyeX, y: eyeY, z: eyeZ },
    lookAt: { x: targetX, y: focusY, z: targetZ },
  };
}
