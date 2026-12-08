import * as THREE from 'three';
import { expect, it } from 'vitest';
import { SpriteBillboard } from './sprite-billboard';

import { paperdollFrameRect, placePaperdollBillboard } from './paperdoll-billboard';

it.each([0, Math.PI / 4])('直立紙娃娃在鏡頭方位角 %s 時保留腳底和地形深度', (yaw) => {
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(100 * Math.sin(yaw), 100, 100 * Math.cos(yaw));
  camera.lookAt(0, 0, 0);
  const body = new THREE.Mesh();
  const head = new THREE.Mesh();
  placePaperdollBillboard(body, camera, 20, 4, 30, 0);
  placePaperdollBillboard(head, camera, 20, 4, 30, 1);
  body.updateMatrixWorld();
  const toe = body.localToWorld(new THREE.Vector3(0, -10, 0));
  expect(toe.y).toBeGreaterThan(4);
  expect(toe.z).toBeCloseTo(body.position.z);
  expect(body.rotation.y).toBeCloseTo(yaw);
  expect(head.position.distanceTo(body.position)).toBeCloseTo(0.6);
});

it('角色平面使用圖集倍率，部件位移維持原始世界單位', () => {
  const canvas = document.createElement('canvas');
  const billboard = new SpriteBillboard(canvas, 1);
  billboard.setFrame(paperdollFrameRect([0, 0, 16, 20, 8, 17, 1.5], 4, -3));
  const position = billboard.object3d.geometry.getAttribute('position');
  expect(position.getX(0)).toBe(-8);
  expect(position.getY(0)).toBe(28.5);
  expect(position.getX(1) - position.getX(0)).toBe(24);
  expect(position.getY(0) - position.getY(2)).toBe(30);
  billboard.dispose();
});
