import * as THREE from 'three';
import { expect, it } from 'vitest';
import { SpriteBillboard, type SpriteFrameRect } from './sprite-billboard';

import { enhancedPaperdollFrame, paperdollFrameRect, placePaperdollBillboard } from './paperdoll-billboard';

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

it.each([0, 1])('放大圖集的原點與輪廓外框不變，UV 避開鄰格，鏡像旗標為 %s', (mirror) => {
  const source = document.createElement('canvas');
  source.width = source.height = 128;
  const enlarged = document.createElement('canvas');
  enlarged.width = enlarged.height = 256;
  const original = new SpriteBillboard(source, 1);
  const enhanced = new SpriteBillboard(enlarged, 1);
  const frame = paperdollFrameRect([16, 24, 33, 25, -9, 32, 0.8, mirror], -4, 5);
  original.setFrame(frame);
  enhanced.setFrame(enhancedPaperdollFrame(frame));
  const geometry = enhanced.object3d.geometry;
  expect(Array.from(geometry.getAttribute('position').array))
    .toEqual(Array.from(original.object3d.geometry.getAttribute('position').array));
  const uv = geometry.getAttribute('uv');
  expect(Math.min(uv.getX(0), uv.getX(1))).toBeCloseTo(32.5 / 256);
  expect(Math.max(uv.getX(0), uv.getX(1))).toBeCloseTo(97.5 / 256);
  expect(uv.getY(0)).toBeCloseTo(48.5 / 256);
  expect(uv.getY(2)).toBeCloseTo(97.5 / 256);
  expect(uv.getX(0) > uv.getX(1)).toBe(Boolean(mirror));
  original.dispose();
  enhanced.dispose();
});

it('同圖集同影格共用幾何，換影格及釋放其中一張平面不影響另一張', () => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const frames = new Map<SpriteFrameRect, THREE.BufferGeometry>();
  const first = new SpriteBillboard(canvas);
  const second = new SpriteBillboard(canvas);
  const frame = paperdollFrameRect([0, 0, 16, 20, 8, 17], 0, 0);
  const other = paperdollFrameRect([16, 0, 16, 20, 8, 17], 0, 0);
  first.setFrame(frame, frames);
  second.setFrame(frame, frames);
  const shared = first.object3d.geometry;
  expect(second.object3d.geometry).toBe(shared);
  const before = Array.from(shared.getAttribute('uv').array);
  let disposed = false;
  shared.addEventListener('dispose', () => { disposed = true; });
  first.setFrame(other, frames);
  expect(first.object3d.geometry).not.toBe(shared);
  first.dispose();
  second.dispose();
  expect(Array.from(shared.getAttribute('uv').array)).toEqual(before);
  expect(disposed).toBe(false);
  for (const geometry of frames.values()) geometry.dispose();
  expect(disposed).toBe(true);
});
