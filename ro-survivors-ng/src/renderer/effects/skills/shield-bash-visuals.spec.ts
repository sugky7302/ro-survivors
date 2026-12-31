import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import type { BattleProjectileState } from '@game/presentation';
import { ShieldBashVisuals } from './shield-bash-visuals';

/** 以可旋轉的鏡頭測試施放、命中及離場清理，不建立 WebGL 內容。 */
function fixture(reduced = false) {
  const group = new THREE.Group();
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 30000);
  camera.position.set(0, 700, 700);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const shields = new ShieldBashVisuals(group, camera, () => 3, () => reduced);
  const shot: BattleProjectileState = {
    id: 1, skillId: 'shield_bash', owner: 'player', x: 112, y: 0, vx: 434, vy: 0,
    angle: 0, radius: 68, pierceLeft: 99, ttlMs: 430, maxTtlMs: 570, fx: 'fx_shield_bash',
  };
  return { group, camera, shields, shot };
}

it('架盾跟隨角色，蓄力後回收再交接至實際發射點，暫停時重繪不會自行前進', () => {
  const { group, shields, shot } = fixture();
  const player = { x: 0, y: 10 };
  const form = shields.form(() => player, 0, 500);
  const model = group.getObjectByName('shield-bash-model')!;
  const plate = group.getObjectByName('shield-bash-steel') as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  expect(plate.geometry.getAttribute('color').count).toBe(plate.geometry.getAttribute('position').count);
  expect(plate.geometry.getAttribute('position').count).toBeLessThan(1500);
  form.frame(250, .65);
  expect(model.position.toArray()).toEqual([60, 42, 10]);
  const shine = plate.material.uniforms['sweep']!.value;
  form.frame(250, .65);
  expect(plate.material.uniforms['sweep']!.value).toBe(shine);
  expect(plate.material.uniforms['opacity']!.value).toBe(.65);
  player.x = 20;
  form.frame(420, 1);
  expect(model.position.x).toBeLessThan(68);
  form.frame(500, 1);
  expect(model.position.x).toBe(68);
  const geometry = vi.spyOn(plate.geometry, 'dispose');
  const material = vi.spyOn(plate.material, 'dispose');
  form.dispose();
  expect(material).toHaveBeenCalledTimes(1);
  expect(geometry).not.toHaveBeenCalled();
  const flight = shields.flight();
  flight.frame(shot, .85);
  expect(group.getObjectByName('shield-bash-model')!.position.toArray()).toEqual([112, 42, 0]);
  expect((group.getObjectByName('shield-bash-steel') as THREE.Mesh).geometry).toBe(plate.geometry);
  expect(group.getObjectByName('shield-bash-wind')!.visible).toBe(true);
  expect(group.getObjectByName('shield-bash-impact')).toBeUndefined();
  flight.dispose();
  expect(group.children).toHaveLength(0);
  shields.dispose();
  expect(geometry).toHaveBeenCalledTimes(1);
});

it('穿透時以最近的盾牌決定弧線方向，各命中點分開淡出並限制同時繪製的數量', () => {
  const { group, camera, shields, shot } = fixture();
  shields.track([shot, { ...shot, id: 2, x: -200, angle: Math.PI }]);
  const hits = Array.from({ length: 7 }, () => shields.impact({ x: 175, y: 0 }, { x: 220, y: 0 }));
  expect(hits[6]).toBeUndefined();
  expect(group.children).toHaveLength(6);
  const first = group.children[0]! as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  hits[0]!.frame(40, .8);
  expect(first.position.toArray()).toEqual([175, 24, 0]);
  expect(first.quaternion.angleTo(camera.quaternion)).toBeCloseTo(0);
  const scale = first.scale.x;
  hits[0]!.frame(210, .8);
  expect(first.scale.x).toBeGreaterThan(scale);
  expect(first.material.opacity).toBeLessThan(.4);
  for (const hit of hits) hit?.dispose();
  expect(group.children).toHaveLength(0);
  const again = shields.impact(shot, shot);
  expect(again).toBeDefined();
  again!.dispose();
  shields.dispose();
});

it('減少動態時不產生拖尾、火星與掃光，保留命中位置與不放大的弧線', () => {
  const { group, shields, shot } = fixture(true);
  const flight = shields.flight();
  flight.frame(shot, 1);
  expect(group.getObjectByName('shield-bash-wind')).toBeUndefined();
  const plate = group.getObjectByName('shield-bash-steel') as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  expect(plate.material.uniforms['sweep']!.value).toBe(-100);
  const hit = shields.impact(shot, { x: 0, y: 0 })!;
  const arc = group.getObjectByName('shield-bash-impact') as THREE.Mesh;
  hit.frame(10, 1);
  const scale = arc.scale.x;
  hit.frame(150, 1);
  expect(arc.scale.x).toBe(scale);
  expect(arc.geometry.index!.count).toBe(3 * 20 * 6);
  flight.dispose();
  hit.dispose();
  shields.dispose();
});
