import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { sharedStrLoader, type AssetManifest, type StrAnimationAsset } from '@shared/lib/assets';
import type { BattleZoneState } from '../model/battle-state';
import { MageSkillVisuals, mageBoltPose, mageSoulPose } from './mage-skill-visuals';

afterEach(() => vi.restoreAllMocks());

it('火箭術換貼圖，冰箭術沿同一個曲線落地並淡出', () => {
  expect(mageBoltPose(0, 6, 1)).toMatchObject({ frame: 0, height: 670 });
  expect(mageBoltPose(60, 6, 1).frame).toBe(2);
  expect(mageBoltPose(200, 1, -1)).toMatchObject({ frame: 0 });
  expect(mageBoltPose(200, 1, -1).offset).toBeLessThan(0);
  expect(mageBoltPose(0, 6, 1).offset).toBeCloseTo(70.4);
  expect(mageBoltPose(0, 6, 1).rotation).toBeCloseTo(-1.68036);
  expect(mageBoltPose(0, 1, -1).rotation).toBeCloseTo(-1.46124);
  expect(mageBoltPose(225, 6, 1).height).toBeCloseTo(510);
  expect(mageBoltPose(450, 6, 1)).toMatchObject({ offset: 0, height: 30, opacity: 0 });
});

it('靈魂攻擊從施放者出發，經弧線抵達目標', () => {
  const source = { x: 10, y: 10 };
  const target = { x: 310, y: 10 };
  expect(mageSoulPose(source, target, 0, 0)).toMatchObject(source);
  expect(mageSoulPose(source, target, 0, 0.5).y).toBeCloseTo(90);
  expect(mageSoulPose(source, target, 0, 1).x).toBeCloseTo(target.x);
  expect(mageSoulPose(source, target, 0, 1).y).toBeCloseTo(target.y);
});

it('雷擊術與雷爆術載入不同 STR；火焰之壁隨格位移動與移除', async () => {
  const group = new THREE.Group();
  const manifest = {
    str: Object.fromEntries(['str_lightning', 'str_windhit1', 'str_thunderstorm', 'str_firewall1'].map((id) => [id, `str/${id}/str.json`])),
  } as AssetManifest;
  const asset: StrAnimationAsset = {
    id: 'test',
    data: { fps: 60, maxKey: 2, layers: [{ tex: [], keys: [] }] },
    images: [[]],
  };
  const loader = vi.spyOn(sharedStrLoader, 'loadAnimation').mockResolvedValue(asset);
  const effects = new MageSkillVisuals(group, manifest, () => 0, new THREE.PerspectiveCamera());
  const center = { x: 5, y: 5 };
  effects.add({ type: 'fx', fx: 'fx_lightning', radius: 20, ...center }, center);
  effects.add({ type: 'fx', fx: 'fx_thunderstorm', radius: 20, ...center }, center);
  const zone: BattleZoneState = {
    ...center, id: 1, owner: 'player', kind: 'wall', radius: 42, ttlMs: 3000, maxTtlMs: 3000,
    skillId: 'fire_wall', fx: 'fx_fire_wall',
  };
  effects.syncWalls([zone], 1, 1);
  await Promise.resolve();
  await Promise.resolve();
  expect(loader.mock.calls.map(([, key]) => key)).toEqual(['str_lightning', 'str_windhit1', 'str_thunderstorm', 'str_firewall1']);
  expect(effects.hasWall(zone.id)).toBe(true);
  expect(group.children).toHaveLength(4);
  effects.syncWalls([], 16, 1);
  expect(effects.hasWall(zone.id)).toBe(false);
  expect(group.children).toHaveLength(3);
  effects.dispose();
  expect(group.children).toHaveLength(0);
});

it('心靈爆破立即顯示地面脈衝並於期限內清除', () => {
  const group = new THREE.Group();
  const effects = new MageSkillVisuals(group, { fxTextures: {} } as AssetManifest, () => 11, new THREE.PerspectiveCamera());
  const center = { x: 20, y: 30 };
  effects.add({ type: 'fx', fx: 'fx_napalm', radius: 60, ...center }, center);
  effects.update(160, 0.5);
  const pulse = group.children[0] as THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  expect(pulse.position.toArray()).toEqual([20, 15, 30]);
  expect(pulse.material.opacity).toBeCloseTo(0.5);
  const first = pulse.scale.x;
  effects.update(250, 0.5);
  expect(pulse.scale.x).toBeGreaterThan(first);
  expect(pulse.material.opacity).toBeLessThan(0.5);
  effects.update(1, 0.5);
  expect(group.children).toHaveLength(0);
});
