import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { RoomDungeon } from './room-dungeon';
import { cliffHeight, roomCliffs } from './room-cliffs';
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

it('開門只切換木扉和光幕，換房才回收山壁，借用的圖集仍歸原地圖所有', () => {
  const scene = new THREE.Scene();
  const atlas = new THREE.Texture();
  const atlasDispose = vi.spyOn(atlas, 'dispose');
  const dungeon = new RoomDungeon(scene, atlas);
  dungeon.update(room);
  const group = scene.children[0]!;
  expect(group.position.toArray()).toEqual([2048, 0, 2048]);
  const floor = group.children[0] as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  const cliff = group.getObjectByName('room-cliffs') as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  expect(cliff.material.uniforms['atlas']!.value).toBe(atlas);
  const texture = vi.spyOn(floor.material.map!, 'dispose');
  const terrain = vi.spyOn(cliff.geometry, 'dispose');
  const doors = group.getObjectByName('room-gate-doors') as THREE.Mesh;
  const warp = group.getObjectByName('room-warp') as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  const gate = vi.spyOn(doors.geometry, 'dispose');
  expect(doors.visible).toBe(true);
  expect(warp.material.uniforms['unlocked']!.value).toBe(0);
  dungeon.update({ ...room, remaining: 1 });
  expect(gate).not.toHaveBeenCalled();
  dungeon.update({ ...room, cleared: true, remaining: 0 });
  expect(gate).not.toHaveBeenCalled();
  expect(doors.visible).toBe(false);
  dungeon.update({ ...room, cleared: true }, 320);
  expect(warp.material.uniforms['unlocked']!.value).toBe(1);
  dungeon.update({ ...room, cleared: true }, 640, true);
  expect(warp.material.uniforms['seconds']!.value).toBe(0);
  expect(warp.material.uniforms['unlocked']!.value).toBe(1);
  expect(group.children[0]).toBe(floor);
  expect(group.getObjectByName('room-cliffs')).toBe(cliff);
  expect(terrain).not.toHaveBeenCalled();
  dungeon.update({ ...room, layout: { ...layout, theme: 'cave' } });
  expect(terrain).toHaveBeenCalledTimes(1);
  expect(gate).toHaveBeenCalledTimes(1);
  expect(group.getObjectByName('room-gate-doors')?.visible).toBe(true);
  expect(texture).toHaveBeenCalledTimes(1);
  dungeon.dispose();
  dungeon.dispose();
  expect(atlasDispose).not.toHaveBeenCalled();
  expect(scene.children).toHaveLength(0);
  expect(group.children).toHaveLength(0);
  atlas.dispose();
});

it.each(['field', 'cave'] as const)('%s 山稜連續跨格，門洞與可走格中心保留零高度地板', theme => {
  const plan = { ...layout, theme };
  for (const [j, row] of plan.rows.entries()) {
    for (const [i, cell] of [...row].entries()) {
      const height = cliffHeight(plan, i, j);
      if (cell === '#' || cell === 'O') expect(height).toBeGreaterThan(0);
      else expect(height).toBeLessThan(0);
    }
  }
  expect(cliffHeight(plan, 0, 1.5)).toBeGreaterThan(0);
  expect(cliffHeight(plan, 0, 1)).not.toBe(cliffHeight(plan, 0, 2));
  const ridge = roomCliffs(plan);
  expect(ridge.geometry.getAttribute('position').count).toBeLessThan(2500);
  expect(ridge.geometry.index?.count).toBeGreaterThan(0);
  ridge.geometry.dispose();
  (ridge.material as THREE.Material).dispose();
});

it.each(['field','cave'] as const)('%s 的偏心入口、三扇門和光紋對齊格心，王房不開出口', theme => {
  const scene = new THREE.Scene();
  const dungeon = new RoomDungeon(scene);
  const map = { ...layout, theme, rows: ['#D###D###D#', '#.........#', '#.........#', '###E#######'] };
  dungeon.update({ ...room, layout: map, kind: 'boss', cleared: true }, 420);
  const gates = scene.getObjectByName('room-gate-frames') as THREE.Mesh;
  const warp = scene.getObjectByName('room-warp') as THREE.Mesh;
  expect(scene.getObjectByName('room-gate-doors')?.visible).toBe(true);
  expect([...gates.geometry.attributes['position']!.array].every(Number.isFinite)).toBe(true);
  gates.geometry.computeBoundingBox();
  expect(gates.geometry.boundingBox!.max.y).toBeLessThanOrEqual(144);
  const points = warp.geometry.attributes['position']!;
  expect(points.count).toBe(28);
  // 每個出口兩片光面，最後一片是偏左兩格的南入口。
  expect([0,8,16,24].map(i => (points.getX(i)+points.getX(i+1))/2)).toEqual([-256,0,256,-128]);
  dungeon.dispose();
});

it('石板顯示站定進度，使用後十字暗下，換房時釋放網格', () => {
  const scene = new THREE.Scene();
  const dungeon = new RoomDungeon(scene);
  const plate = { x: 2112, y: 1984, radius: 35, holdMs: 0, requiredMs: 700, used: false, available: true };
  dungeon.update({ ...room, plate });
  const cross = scene.getObjectByName('room-healing-cross') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  const bar = scene.getObjectByName('room-healing-progress')!;
  expect(cross.position.toArray()).toEqual([64, 0, -64]);
  expect(bar.visible).toBe(false);
  const bright = cross.material.color.g;
  dungeon.update({ ...room, plate: { ...plate, holdMs: 350 } });
  expect(bar.visible).toBe(true);
  expect(bar.scale.x).toBe(.5);
  dungeon.update({ ...room, plate: { ...plate, holdMs: 700, used: true, available: false } });
  expect(bar.visible).toBe(false);
  expect(cross.material.color.g).toBeLessThan(bright);
  const dispose = vi.spyOn(cross.geometry, 'dispose');
  dungeon.update({ ...room, layout: { ...layout } });
  expect(dispose).toHaveBeenCalledOnce();
  expect(scene.getObjectByName('room-healing-cross')).toBeUndefined();
  dungeon.dispose();
});

it('地面預警置於角色下方，半徑跟隨判定區並只按戰鬥倒數更新', () => {
  const scene = new THREE.Scene();
  const dungeon = new RoomDungeon(scene);
  const warning = { x: 2000, y: 2180, radius: 90, durationMs: 1150, remainingMs: 1080 };
  dungeon.update({ ...room, warning });
  const mesh = scene.getObjectByName('room-warning') as THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  expect(mesh.getWorldPosition(new THREE.Vector3()).toArray()).toEqual([2000, 1.5, 2180]);
  expect(mesh.geometry.parameters.radius * mesh.scale.x).toBe(90);
  expect(mesh.rotation.x).toBe(-Math.PI / 2);
  expect(mesh.renderOrder).toBe(1);
  expect(mesh.material.depthWrite).toBe(false);
  expect(mesh.material.color.getHex()).toBe(0xff2e1a);
  expect(mesh.material.opacity).toBe(.5);
  dungeon.update({ ...room, warning }, 3000);
  expect(mesh.material.opacity).toBe(.5);
  dungeon.update({ ...room, warning: { ...warning, remainingMs: 1 } });
  expect(mesh.material.opacity).toBe(1);
  dungeon.update(room);
  expect(mesh.visible).toBe(false);
  dungeon.update({ ...room, warning: { ...warning, radius: 64 } });
  expect(scene.getObjectByName('room-warning')).toBe(mesh);
  expect(mesh.visible).toBe(true);
  expect(mesh.geometry.parameters.radius * mesh.scale.x).toBe(64);
  const geometry = vi.spyOn(mesh.geometry, 'dispose');
  const material = vi.spyOn(mesh.material, 'dispose');
  const cave = { ...room, layout: { ...layout, theme: 'cave' as const }, warning: { ...warning, radius: 64 } };
  dungeon.update(cave, 0, false, { x: 2065, y: 2180 });
  const seal = scene.getObjectByName('room-warning') as THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  expect(seal.material.color.getHex()).toBe(0x3aabff);
  dungeon.update(cave, 0, false, { x: 2064, y: 2180 });
  expect(seal.material.color.getHex()).toBe(0x5ff391);
  dungeon.update({ ...cave, cleared: true });
  expect(seal.visible).toBe(false);
  dungeon.dispose();
  expect(geometry).toHaveBeenCalledTimes(1);
  expect(material).toHaveBeenCalledTimes(1);
  expect(scene.children).toHaveLength(0);
});

it('原野中島只保留貼圖山壁和原有樹木，洞穴仍有礦石', () => {
  const scene = new THREE.Scene();
  const dungeon = new RoomDungeon(scene);
  // 格圖 y = 2 的島壁與石柱分別命中灌木和樹木的位置。
  const rows = ['####D####', '#.......#', '##O###..#', '#.......#', '####E####'];
  dungeon.update({ ...room, layout: { ...layout, rows } });
  const group = scene.children[0]!;
  expect(group.getObjectByName('room-cliffs')).toBeDefined();
  expect(group.getObjectByName('room-trees')).toBeDefined();
  expect(group.children.some(child => child instanceof THREE.InstancedMesh &&
    child.geometry instanceof THREE.IcosahedronGeometry)).toBe(false);
  dungeon.update({ ...room, layout: { ...layout, rows, theme: 'cave' } });
  expect(group.getObjectByName('room-trees')).toBeUndefined();
  expect(group.children.some(child => child instanceof THREE.InstancedMesh &&
    child.geometry instanceof THREE.IcosahedronGeometry)).toBe(true);
  dungeon.dispose();
});
