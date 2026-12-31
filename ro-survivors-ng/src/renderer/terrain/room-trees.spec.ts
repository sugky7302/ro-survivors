import * as THREE from 'three';
import { expect, it } from 'vitest';
import { roomTrees } from './room-trees';

const origin = { x: 0, y: 0, z: 0, seed: 44 };

/** 模擬房間退場。所有資源均由此批網格持有，不保留共用材質或貼圖。 */
function release(mesh: THREE.Mesh): void {
  mesh.geometry.dispose();
  (mesh.material as THREE.Material).dispose();
}

it('整房樹木以單一索引網格呈現，不增加貼圖與材質批次', () => {
  const sites = [0, 44, 60, 82].map((seed, i) => ({ x: i * 128, y: 18, z: 32, seed }));
  const mesh = roomTrees(sites);
  const geometry = mesh.geometry;
  const vertices = geometry.getAttribute('position');
  const colors = geometry.getAttribute('color');
  const indices = geometry.index!;
  expect(mesh.name).toBe('room-trees');
  expect(mesh.children).toHaveLength(0);
  expect(geometry.groups).toHaveLength(0);
  expect(mesh.material).toMatchObject({ vertexColors: true, transparent: false, map: null });
  expect(indices.count / 3).toBeLessThan(7000 * sites.length);
  expect(indices.count % 3).toBe(0);
  expect(indices.array.every(index => index < vertices.count)).toBe(true);
  expect(vertices.array.every(Number.isFinite)).toBe(true);
  expect(colors.count).toBe(vertices.count);
  expect(colors.array.every(channel => channel >= 0 && channel <= 1)).toBe(true);
  release(mesh);
});

it('原野所有可能的種子都保留寬冠與外露樹幹，葉尖不越過相鄰格心', () => {
  for (let seed = 0; seed <= 100; seed++) {
    const mesh = roomTrees([{ ...origin, seed }]);
    const geometry = mesh.geometry;
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    expect(max.x - min.x).toBeGreaterThanOrEqual(88);
    expect(max.x - min.x).toBeLessThanOrEqual(120);
    expect(max.y - min.y).toBeGreaterThanOrEqual(90);
    expect(max.y - min.y).toBeLessThanOrEqual(134);
    expect(min.y).toBeLessThan(0);
    const pos = geometry.getAttribute('position');
    let crownRadius = 0;
    let trunkRadius = 0;
    for (let i = 0; i < pos.count; i++) {
      const radius = Math.hypot(pos.getX(i), pos.getZ(i));
      const y = pos.getY(i);
      if (y > 40) crownRadius = Math.max(crownRadius, radius);
      else if (y > 19 && y < 25) trunkRadius = Math.max(trunkRadius, radius);
    }
    expect(crownRadius).toBeLessThan(60);
    expect(crownRadius).toBeGreaterThan(2 * trunkRadius);
    release(mesh);
  }
});

it('相同種子重建時不受其他樹影響，位置沿用岩脊的局部座標', () => {
  const offset = { x: 128, y: 51, z: -320, seed: origin.seed };
  const first = roomTrees([origin]);
  const second = roomTrees([{ ...origin, seed: 33 }, offset]);
  const a = first.geometry.getAttribute('position');
  const b = second.geometry.getAttribute('position');
  const colors = first.geometry.getAttribute('color').array;
  const combined = second.geometry.getAttribute('color').array;
  expect(b.count).toBe(2 * a.count);
  expect(colors.every((value, i) => value === combined[colors.length + i])).toBe(true);
  expect(colors.some((value, i) => value !== combined[i])).toBe(true);
  let error = 0;
  for (let i = 0; i < a.count; i++) {
    const j = a.count + i;
    error = Math.max(error, Math.abs(b.getX(j) - a.getX(i) - offset.x),
      Math.abs(b.getY(j) - a.getY(i) - offset.y), Math.abs(b.getZ(j) - a.getZ(i) - offset.z));
  }
  expect(error).toBeLessThan(.0001);
  release(first);
  release(second);
});

it('沒有樹木的房間回傳可直接釋放的空網格', () => {
  const mesh = roomTrees([]);
  expect(mesh.geometry.index!.count).toBe(0);
  expect(mesh.geometry.getAttribute('position').count).toBe(0);
  release(mesh);
});
