import * as THREE from 'three';
import { expect, it } from 'vitest';
import { placePaperdollBillboard } from './paperdoll-billboard';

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
