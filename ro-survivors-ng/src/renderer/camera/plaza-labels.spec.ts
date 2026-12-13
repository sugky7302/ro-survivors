import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { computePlazaCameraPose, createPlazaCamera } from './plaza-camera';
import {
  computeBillboardHeadWorldPoint,
  layoutNpcLabels,
  projectWorldPointToScreen,
} from './plaza-labels';

/** 以實際鏡頭矩陣驗證名牌的螢幕座標。 */
function makeViewProjection(width: number, height: number, yaw = 0) {
  const pose = computePlazaCameraPose(
    { ...createPlazaCamera(0.3), yaw, targetYaw: yaw },
    2048,
    2378,
    0,
    width,
    height,
  );
  const camera = new THREE.PerspectiveCamera(pose.fov, pose.aspect, pose.near, pose.far);
  camera.position.set(pose.eye.x, pose.eye.y, pose.eye.z);
  camera.up.set(0, 1, 0);
  camera.lookAt(pose.lookAt.x, pose.lookAt.y, pose.lookAt.z);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  const vp = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  const camUp = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
  return { vp: vp.elements, camUp, pose };
}

describe('plaza-labels 3D 投影與排版', () => {
  it('將鏡頭焦點投影至畫面中央，頭頂抬升點位於腳底正上方', () => {
    const { vp, camUp, pose } = makeViewProjection(1280, 800);
    const center = projectWorldPointToScreen(pose.lookAt, vp, 1280, 800);
    expect(center.visible).toBe(true);
    expect(center.x).toBeCloseTo(640, 1);
    expect(center.y).toBeCloseTo(400, 1);

    const feet = projectWorldPointToScreen({ x: 2189, y: 0, z: 2426 }, vp, 1280, 800);
    const headWorld = computeBillboardHeadWorldPoint({ x: 2189, y: 0, z: 2426 }, camUp, 130);
    const head = projectWorldPointToScreen(headWorld, vp, 1280, 800);
    expect(head.visible).toBe(true);
    expect(head.x).toBeCloseTo(feet.x, 1);
    expect(head.y).toBeLessThan(feet.y);
  });

  it('鏡頭旋轉後 NPC 投影位置同步移動，鏡頭背後的點標記為不可見', () => {
    const { vp: vp0 } = makeViewProjection(1280, 800, 0);
    const { vp: vpRot } = makeViewProjection(1280, 800, 0.5);
    const npc = { x: 2189, y: 100, z: 2426 };
    const p0 = projectWorldPointToScreen(npc, vp0, 1280, 800);
    const p1 = projectWorldPointToScreen(npc, vpRot, 1280, 800);
    expect(p0.visible).toBe(true);
    expect(p1.visible).toBe(true);
    expect(Math.abs(p1.x - p0.x)).toBeGreaterThan(20);

    const behindCamera = projectWorldPointToScreen({ x: 2048, y: 5000, z: 9000 }, vp0, 1280, 800);
    expect(behindCamera.visible).toBe(false);
  });

  it('layoutNpcLabels 會把重疊的上方標籤往上推開並保留不可見項目', () => {
    const placed = layoutNpcLabels([
      { id: 'front', x: 500, y: 300, width: 100, height: 22, visible: true },
      { id: 'back', x: 520, y: 292, width: 100, height: 22, visible: true },
      { id: 'hidden', x: -1e5, y: -1e5, width: 80, height: 22, visible: false },
    ]);
    const front = placed.find((p) => p.id === 'front')!;
    const back = placed.find((p) => p.id === 'back')!;
    const hidden = placed.find((p) => p.id === 'hidden')!;
    expect(front.y).toBe(300);
    expect(back.y).toBe(300 - 22 - 2);
    expect(hidden.visible).toBe(false);
  });
});
