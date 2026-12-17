import * as THREE from 'three';
import { expect, it } from 'vitest';
import { hasPsiMantle, PsiMantleTrail } from './psi-mantle-trail';
import { SpriteBillboard } from './sprite-billboard';

it('能量外套限存活、增益有效且仍有護盾的角色', () => {
  const buff = { id: 'psiMantle', remainingMs: 1, durationMs: 20000, value: 20, stacks: 1 };
  const player = { dead: false, shield: 1, buffs: [buff] };
  expect(hasPsiMantle(player)).toBe(true);
  expect(hasPsiMantle({ ...player, dead: true })).toBe(false);
  expect(hasPsiMantle({ ...player, shield: 0 })).toBe(false);
  expect(hasPsiMantle({ ...player, buffs: [] })).toBe(false);
  expect(hasPsiMantle({ ...player, buffs: [{ ...buff, remainingMs: 0 }] })).toBe(false);
});

it('保留移動時的世界座標與影格，停步淡出，失效立即清除', () => {
  const trail = new PsiMantleTrail();
  const camera = new THREE.PerspectiveCamera();
  const scene = new THREE.Scene();
  const image = document.createElement('canvas');
  const source = new SpriteBillboard(image);
  source.setTexture(image);
  const sources = new Map([['body', source]]);
  const asset = { image, data: { frames: [[0, 0, 8, 8], [8, 0, 8, 8]], actions: {} } };
  /** 以不同步伐取樣，驗證舊影格不會跟隨角色更新。 */
  function step(time: number, x: number, moving: boolean, frame: number): void {
    const layer = { role: 'body', order: 0, dx: 0, dy: 0, asset, entry: [frame] };
    trail.render(scene, camera, { x, y: 0, moving }, 0, time, [layer], sources, 1);
  }
  step(0, 10, true, 0);
  step(100, 25, true, 1);
  const [first, second] = scene.children as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[];
  expect(first.position.x).toBe(10);
  expect(second.position.x).toBe(25);
  expect(first.geometry.getAttribute('uv').getX(0)).toBe(0);
  expect(second.geometry.getAttribute('uv').getX(0)).toBeGreaterThan(0);
  const before = second.material.opacity;
  step(210, 25, false, 1);
  expect(second.material.opacity).toBeLessThan(before);
  step(500, 25, false, 1);
  expect(scene.children.every(mesh => !mesh.visible)).toBe(true);
  // 每秒移動 150 單位時，兩百毫秒前的姿勢應仍清楚可見。
  for (let t = 600; t <= 1200; t += 20) step(t, 25 + (t - 600) * 0.15, true, 0);
  const separated = scene.children.find(mesh => mesh.visible && mesh.position.x === 85) as
    THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  expect(separated.material.opacity).toBeGreaterThan(0.35);
  expect(separated.material.depthWrite).toBe(false);
  expect(separated.renderOrder).toBeLessThan(3);
  expect(scene.children.some(mesh => mesh.visible)).toBe(true);
  trail.clear();
  expect(scene.children.every(mesh => !mesh.visible)).toBe(true);
  trail.dispose();
  expect(scene.children).toHaveLength(0);
  source.dispose();
});
