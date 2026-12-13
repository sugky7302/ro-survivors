import * as THREE from 'three';
import { expect, it } from 'vitest';

import { SPRITE_NEAR_BIAS, placeUprightBillboard } from './sprite-billboard';

/** 建立俯視鏡頭，回傳鏡頭與其視線方向，供直立擺放的斷言使用。 */
function topDownCamera(pitch: number, yaw: number): { camera: THREE.PerspectiveCamera; back: THREE.Vector3 } {
  const camera = new THREE.PerspectiveCamera(45, 1, 1, 1000);
  const distance = 220;
  camera.position.set(
    distance * Math.cos(pitch) * Math.sin(yaw),
    distance * Math.sin(pitch),
    distance * Math.cos(pitch) * Math.cos(yaw),
  );
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const back = camera.getWorldDirection(new THREE.Vector3()).negate();
  return { camera, back };
}

it('直立精靈沿視線軸推離地形，投影位置與腳底高度不變', () => {
  const { camera, back } = topDownCamera(1.0, 0.6);
  const mesh = new THREE.Mesh();
  placeUprightBillboard(mesh, camera, 40, 7, -25, 0);
  const offset = mesh.position.clone().sub(new THREE.Vector3(40, 7, -25));
  // 偏量完全落在視線軸上，因此螢幕位置不變、只改變與地形的深度關係。
  expect(offset.length()).toBeCloseTo(SPRITE_NEAR_BIAS);
  expect(offset.clone().normalize().dot(back)).toBeCloseTo(1);
});

it('直立精靈不隨鏡頭俯角傾倒，並補償俯視造成的高度壓縮', () => {
  // 俯角 0.9 弧度：水平分量仍大於下限 0.5，可直接驗證高度補償。
  const pitch = 0.9;
  const { camera } = topDownCamera(pitch, Math.PI / 3);
  const mesh = new THREE.Mesh();
  placeUprightBillboard(mesh, camera, 0, 3, 0, 0);
  // 只有繞 y 軸旋轉，沒有俯仰或翻滾，平面因此不會斜穿地形。
  expect(mesh.rotation.x).toBe(0);
  expect(mesh.rotation.z).toBe(0);
  expect(mesh.rotation.y).toBeCloseTo(Math.PI / 3);
  expect(mesh.scale.y).toBeCloseTo(1 / Math.max(0.5, Math.cos(pitch)));
  mesh.updateMatrixWorld();
  const foot = mesh.localToWorld(new THREE.Vector3(0, 0, 0));
  expect(foot.y).toBeGreaterThan(3);
});

it('同層精靈共用偏量，圖層越靠前越接近鏡頭', () => {
  const { camera, back } = topDownCamera(1.0, 0);
  const pet = new THREE.Mesh();
  const front = new THREE.Mesh();
  placeUprightBillboard(pet, camera, 10, 0, 10, 0);
  placeUprightBillboard(front, camera, 10, 0, 10, 3);
  expect(front.position.clone().sub(pet.position).dot(back)).toBeCloseTo(1.8);
});
