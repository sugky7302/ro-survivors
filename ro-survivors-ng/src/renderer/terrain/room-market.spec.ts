import * as THREE from 'three';
import { expect, it } from 'vitest';
import type { BattleState } from '@game/presentation';
import { roomMarket } from './room-market';

/** 模擬兩種地表，驗證攤位位置不依賴世界原點或地圖貼圖。 */
function shopRoom(theme: 'field' | 'cave'): NonNullable<BattleState['roomCombat']> {
  return {
    kind: 'fight', index: 2, centerX: 2048, centerY: 2048, radius: 416, cleared: true, remaining: 0,
    layout: {
      theme, tileSize: 64,
      rows: ['##D###D###D##', ...Array<string>(9).fill('#.....P.....#'), '######E######'],
    },
    shop: {
      merchant: { x: 1804.8, y: 2048 }, smith: { x: 2291.2, y: 2144 }, dummy: { x: 2304, y: 1936 },
      radius: 80, active: false, damage: 0, dps: 0, elapsedMs: 0,
    },
  };
}

it.each(['field', 'cave'] as const)('%s 只繪製一個商店網格，五座攤位與試打點對齊，南北通路沒有高低障礙', theme => {
  const room = shopRoom(theme);
  const market = roomMarket(room);
  const material = market.material as THREE.MeshBasicMaterial;
  expect(market.position.toArray()).toEqual([0, 0, 0]);
  expect(market.children).toHaveLength(0);
  expect(material.map).toBeNull();
  expect(material.vertexColors).toBe(true);
  const geometry = market.geometry;
  const vertices = geometry.getAttribute('position');
  expect(vertices.count).toEqual(geometry.getAttribute('color').count);
  expect(geometry.index!.count / 3).toBeLessThan(5000);
  const points = Array.from({ length: vertices.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(vertices, i));
  expect(points.every(p => Number.isFinite(p.x + p.y + p.z))).toBe(true);
  expect(points.filter(p => Math.abs(p.z) > 228).every(p => p.y < .5)).toBe(true);
  for (const [x, z] of [[-128, -64], [0, -64], [128, -64], [-64, 64], [64, 64]] as const) {
    const top = points.filter(p => Math.abs(p.x - x) <= 41 && Math.abs(p.z - z) <= 25 && p.y >= 21);
    const bounds = new THREE.Box3().setFromPoints(top);
    expect(bounds.getCenter(new THREE.Vector3()).x).toBeCloseTo(x);
    expect(bounds.max.y).toBeCloseTo(21.3);
    expect(bounds.max.x - bounds.min.x).toBeGreaterThan(64);
    expect(bounds.max.z - bounds.min.z).toBeGreaterThan(40);
  }
  const { dummy } = room.shop!;
  expect(points.some(p => p.x === dummy.x - room.centerX && p.z === dummy.y - room.centerY + 30 && p.y === 48)).toBe(true);
  expect(Math.max(...points.map(p => p.y))).toBe(106);
  geometry.dispose();
  material.dispose();
});
