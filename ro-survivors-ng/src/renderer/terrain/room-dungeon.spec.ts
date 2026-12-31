import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { RoomDungeon } from './room-dungeon';
import { roomFloor, type DungeonLayout } from './room-floor';

const layout: DungeonLayout = {
  theme: 'field', tileSize: 64, rows: [' #D# ', '#.P.#', '#OP.#', '#.P.#', ' #E# '],
};
const room = {
  layout, centerX: 2048, centerY: 2048, radius: 160, kind: 'fight', index: 0, cleared: false, remaining: 3,
} as const;

it('原野與洞穴的地板遮罩都保留外角空洞和中心石路', () => {
  const field = roomFloor(layout);
  const cave = roomFloor({ ...layout, theme: 'cave' });
  for (const map of [field, cave]) {
    const { width, height, data } = map.image;
    const center = 4 * (Math.floor(height / 2) * width + Math.floor(width / 2));
    expect(data![3]).toBe(0);
    expect(data![center + 3]).toBe(255);
    map.dispose();
  }
});

it('敵人減少時保留房間批次，開門會汰換舊資源，離場可重複釋放', () => {
  const scene = new THREE.Scene();
  const dungeon = new RoomDungeon(scene);
  dungeon.update(room);
  const group = scene.children[0]!;
  expect(group.position.toArray()).toEqual([2048, 0, 2048]);
  const floor = group.children[0] as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  const stone = group.children[1] as THREE.InstancedMesh;
  expect(stone.isInstancedMesh).toBe(true);
  expect(stone.count).toBeGreaterThan(layout.rows.length);
  const texture = vi.spyOn(floor.material.map!, 'dispose');
  const batch = vi.spyOn(stone, 'dispose');
  dungeon.update({ ...room, remaining: 1 });
  expect(group.children[0]).toBe(floor);
  expect(texture).not.toHaveBeenCalled();
  dungeon.update({ ...room, cleared: true, remaining: 0 });
  expect(group.children[0]).not.toBe(floor);
  expect(texture).toHaveBeenCalledTimes(1);
  expect(batch).toHaveBeenCalledTimes(1);
  dungeon.dispose();
  dungeon.dispose();
  expect(scene.children).toHaveLength(0);
  expect(group.children).toHaveLength(0);
});
