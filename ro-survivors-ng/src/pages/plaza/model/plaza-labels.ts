/**
 * 廣場浮動名稱標籤的 3D → 螢幕投影與防重疊排版純函式。
 * 來源：ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js 的 `placeNpcLabels` 與 `world3d.project`。
 */

export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
  readonly visible: boolean;
}

export interface WorldVector3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface NpcLabelCandidate {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly visible: boolean;
}

export interface NpcLabelPlacement {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly visible: boolean;
}

/** 視錐外隱藏座標。 */
const OFF_SCREEN = -1e5;

/**
 * 以欄主序（column-major）4×4 View-Projection 矩陣將世界座標投影到螢幕像素座標。
 * 與 Three.js `Vector3.project(camera)` 等價，純計算無 WebGL 依賴。
 */
export function projectWorldPointToScreen(
  point: WorldVector3,
  viewProjectionMatrix: ArrayLike<number>,
  viewportWidth: number,
  viewportHeight: number,
): ScreenPoint {
  const m = viewProjectionMatrix;
  const x = point.x;
  const y = point.y;
  const z = point.z;

  const clipX = m[0] * x + m[4] * y + m[8] * z + m[12];
  const clipY = m[1] * x + m[5] * y + m[9] * z + m[13];
  const clipZ = m[2] * x + m[6] * y + m[10] * z + m[14];
  const clipW = m[3] * x + m[7] * y + m[11] * z + m[15];

  if (clipW <= 1e-6) return { x: OFF_SCREEN, y: OFF_SCREEN, visible: false };
  const ndcX = clipX / clipW;
  const ndcY = clipY / clipW;
  const ndcZ = clipZ / clipW;
  if (ndcZ < -1 || ndcZ > 1) return { x: OFF_SCREEN, y: OFF_SCREEN, visible: false };

  return {
    x: ((ndcX + 1) / 2) * viewportWidth,
    y: ((1 - ndcY) / 2) * viewportHeight,
    visible: true,
  };
}

/**
 * 計算面向鏡頭精靈（billboard）頭頂的世界座標：沿相機上向量抬升指定世界單位。
 */
export function computeBillboardHeadWorldPoint(
  anchor: WorldVector3,
  cameraUp: WorldVector3,
  liftWorld: number,
): WorldVector3 {
  return {
    x: anchor.x + cameraUp.x * liftWorld,
    y: anchor.y + cameraUp.y * liftWorld,
    z: anchor.z + cameraUp.z * liftWorld,
  };
}

/**
 * 原作 `placeNpcLabels` 的防重疊排版：
 * 依螢幕 Y 由下往上排序，若與已放置的標籤矩形重疊，將標籤往上推開（間距預設 2px）。
 */
export function layoutNpcLabels(
  candidates: readonly NpcLabelCandidate[],
  gap = 2,
): NpcLabelPlacement[] {
  const placed: Array<{ l: number; r: number; t: number; b: number }> = [];
  const results = new Map<string, NpcLabelPlacement>();

  const visible = candidates
    .filter((item) => item.visible)
    .sort((a, b) => b.y - a.y);

  for (const item of visible) {
    const halfW = item.width / 2;
    const left = item.x - halfW;
    const right = item.x + halfW;
    let bottom = item.y;

    let moved = true;
    while (moved) {
      moved = false;
      for (const box of placed) {
        if (left < box.r && right > box.l && bottom > box.t && bottom - item.height < box.b) {
          bottom = box.t - gap;
          moved = true;
        }
      }
    }

    placed.push({ l: left, r: right, t: bottom - item.height, b: bottom });
    results.set(item.id, { id: item.id, x: item.x, y: bottom, visible: true });
  }

  return candidates.map(
    (item) => results.get(item.id) ?? { id: item.id, x: OFF_SCREEN, y: OFF_SCREEN, visible: false },
  );
}
