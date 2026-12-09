import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { sharedSpriteLoader, sharedStrLoader, type AssetManifest, type StrAnimationAsset } from '@shared/lib/assets';
import type { BattleMonsterState, BattleZoneState } from '../model/battle-state';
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
  effects.add({ type: 'fx', fx: 'fx_lightning_cloud', radius: 20, ...center }, center);
  effects.add({ type: 'fx', fx: 'fx_lightning', radius: 20, ...center }, center);
  effects.add({ type: 'fx', fx: 'fx_thunderstorm', radius: 20, ...center }, center);
  const zone: BattleZoneState = {
    ...center, id: 1, owner: 'player', kind: 'wall', radius: 42, ttlMs: 3000, maxTtlMs: 3000,
    skillId: 'fire_wall', fx: 'fx_fire_wall',
  };
  effects.syncWalls([zone], 1, 1);
  await Promise.resolve();
  await Promise.resolve();
  expect(loader.mock.calls.map(([, key]) => key)).toEqual(['str_lightning', 'str_thunderstorm', 'str_windhit1', 'str_firewall1']);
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

it('火狩共用原作圖集，火球逐格更新並對齊插值後的碰撞位置', async () => {
  const group = new THREE.Group();
  const manifest = { sprites: { fx_sight: 'sprites/fx_sight.json' } } as unknown as AssetManifest;
  const image = new Image(80, 40);
  const loader = vi.spyOn(sharedSpriteLoader, 'load').mockResolvedValue({
    image,
    data: {
      image: 'fx_sight.png',
      frames: [[0, 0, 30, 40, 15, 20], [30, 0, 25, 35, 12, 17]],
      actions: { a0: { delay: 100, dirs: [[0, 1]], sounds: {} } },
    },
  });
  const visuals = new MageSkillVisuals(group, manifest, (x) => x / 10, new THREE.PerspectiveCamera());
  const orb: BattleZoneState = {
    id: 1, skillId: 'sight', owner: 'player', kind: 'orbit', x: 80, y: 20,
    radius: 32, ttlMs: 10000, maxTtlMs: 10000, fx: 'fx_sight', element: 'fire',
  };
  const other = { ...orb, id: 2, x: -60 };
  try {
    visuals.syncSightOrbs([orb, other], 1);
    await Promise.resolve();
    visuals.syncSightOrbs([orb, other], 1);
    expect(loader).toHaveBeenCalledExactlyOnceWith('sprites/fx_sight.json', 0, 'assets/');
    const [first, second] = group.children as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[];
    expect(first!.position.toArray()).toEqual([80, 33, 20]);
    expect(first!.material.map).toBe(second!.material.map);
    expect(first!.material.blending).toBe(THREE.AdditiveBlending);
    expect(first!.scale.x).toBe(1.8);
    const startUv = first!.geometry.getAttribute('uv').getX(0);

    visuals.syncSightOrbs([{ ...orb, x: 110, y: 40, ttlMs: 9900 }], 0.5);
    expect(first!.geometry.getAttribute('uv').getX(0)).toBeGreaterThan(startUv);
    expect(first!.position.toArray()).toEqual([110, 36, 40]);
    expect(first!.material.opacity).toBe(0.5);
    expect(visuals.hasSightOrb(other.id)).toBe(false);
    expect(group.children).toEqual([first]);
    visuals.syncSightOrbs([], 1);
    expect(group.children).toHaveLength(0);
  } finally {
    visuals.dispose();
  }
});

it('火狩直接命中時載入短火焰，脈衝使用獨立的特效事件', async () => {
  const group = new THREE.Group();
  const assets = {
    str: { str_firehit1: 'str/str_firehit1/str.json', str_firehit2: 'str/str_firehit2/str.json' },
  } as unknown as AssetManifest;
  const asset: StrAnimationAsset = {
    id: 'str_firehit', data: { fps: 60, maxKey: 2, layers: [{ tex: [], keys: [] }] }, images: [[]],
  };
  const load = vi.spyOn(sharedStrLoader, 'loadAnimation').mockResolvedValue(asset);
  const visuals = new MageSkillVisuals(group, assets, () => 0, new THREE.PerspectiveCamera());
  const hit = { type: 'damage', skillId: 'sight', x: 80, y: 20, amount: 5, crit: false, isPlayerTarget: false } as const;
  try {
    visuals.addImpact(hit);
    visuals.addImpact({ ...hit, part: 'Sightrasher' });
    visuals.add({ type: 'fx', x: 80, y: 20, radius: 90, fx: 'fx_sightrasher' }, hit);
    await Promise.resolve();
    expect(load.mock.calls.map(([, id]) => id)).toEqual(['str_firehit1', 'str_firehit2']);
    expect(group.children).toHaveLength(2);
  } finally {
    visuals.dispose();
  }
});

it('怪物落地精靈及附屬水花在角色前方，圖集播放結束後回收', async () => {
  const group = new THREE.Group();
  const camera = new THREE.PerspectiveCamera();
  camera.rotation.x = -0.6;
  const manifest = {
    sprites: { fx_hydra_atk: 'sprites/fx_hydra_atk.json' },
    str: { str_waterhit: 'str/str_waterhit/str.json' },
  } as unknown as AssetManifest;
  vi.spyOn(sharedStrLoader, 'loadAnimation').mockResolvedValue({
    id: 'str_waterhit', data: { fps: 60, maxKey: 60, layers: [{ tex: [], keys: [] }] }, images: [[]],
  });
  const image = document.createElement('canvas');
  image.width = 64;
  image.height = 32;
  vi.spyOn(sharedSpriteLoader, 'load').mockResolvedValue({
    image,
    data: { actions: { a0: { delay: 100, dirs: [[0, 1]], sounds: {} } },
      frames: [[0, 0, 16, 16, 8, 8], [16, 0, 16, 32, 8, 24]] },
  });
  const effects = new MageSkillVisuals(group, manifest, () => 34, camera);
  const event = { type: 'fx', x: 62, y: 71, radius: 38, fx: 'fx_hydra_atk',
    groundSprite: { scale: 1.15, playbackRate: 2.2, str: { id: 'str_waterhit', scale: 0.9 } } } as const;
  effects.add(event, { x: 65, y: 72 });
  await Promise.resolve();
  await Promise.resolve();
  effects.update(50, 0.8);
  const mesh = group.getObjectByName('monster-ground-impact') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  expect(mesh).toBeDefined();
  expect(mesh.renderOrder).toBeGreaterThan(10);
  expect(mesh.material.depthTest).toBe(false);
  expect(mesh.position.toArray()).toEqual([62, 36, 73]);
  expect(mesh.scale.x).toBeCloseTo(1.15);
  expect(mesh.material.opacity).toBe(0.8);
  expect(mesh.quaternion.equals(camera.quaternion)).toBe(true);
  const water = await vi.waitFor(() => {
    const sprite = group.getObjectByName('str_waterhit') as THREE.Sprite | undefined;
    expect(sprite).toBeDefined();
    return sprite!;
  });
  expect(water.renderOrder).toBe(mesh.renderOrder);
  expect(water.material.depthTest).toBe(false);
  effects.update(32, 0.8);
  expect(mesh.geometry.getAttribute('uv').getX(0)).toBe(0.25);
  effects.update(10, 0.8);
  expect(mesh.material.opacity).toBeLessThan(0.8);
  const dispose = vi.spyOn(mesh.geometry, 'dispose');
  effects.update(0, 0.8);
  expect(group.getObjectByName('monster-ground-impact')).toBeUndefined();
  expect(dispose).toHaveBeenCalledOnce();
  effects.dispose();
});


it('冰凍術由近到遠長出冰晶，命中使用凍結 STR，解凍或死亡後回收圖集', async () => {
  const group = new THREE.Group();
  const manifest = {
    sprites: { fx_freeze: 'sprites/fx_freeze.json' },
    str: { str_freeze: 'str/str_freeze/str.json' },
  } as unknown as AssetManifest;
  const asset: StrAnimationAsset = {
    id: 'str_freeze', data: { fps: 60, maxKey: 60, layers: [{ tex: [], keys: [] }] }, images: [[]],
  };
  const loadStr = vi.spyOn(sharedStrLoader, 'loadAnimation').mockResolvedValue(asset);
  const loadSprite = vi.spyOn(sharedSpriteLoader, 'load').mockResolvedValue({
    image: new Image(104, 121),
    data: {
      image: 'fx_freeze.png', frames: [[0, 0, 104, 121, 52, 110]],
      actions: { a0: { delay: 100, dirs: [[0]], sounds: {} } },
    },
  });
  const visuals = new MageSkillVisuals(group, manifest, () => 14, new THREE.PerspectiveCamera());
  const player = { x: 40, y: 20 };
  const target = { x: 190, y: 20 };
  try {
    await Promise.resolve();
    await Promise.resolve();
    visuals.add({
      type: 'fx', fx: 'fx_frost_diver_trail', ...player, radius: 0, durationMs: 550,
      targetX: target.x, targetY: target.y,
    }, player);
    visuals.update(220, 1);
    visuals.update(0, 1);
    const crystals = group.getObjectByName('frost-diver-crystals') as THREE.InstancedMesh;
    const matrix = new THREE.Matrix4();
    crystals.getMatrixAt(0, matrix);
    expect(matrix.determinant()).toBeGreaterThan(0);
    crystals.getMatrixAt(crystals.count - 1, matrix);
    expect(matrix.determinant()).toBe(0);

    visuals.add({ type: 'fx', fx: 'fx_frost_diver', ...target, radius: 0 }, player);
    expect(loadStr.mock.calls.map(([, id]) => id)).toEqual(['str_freeze']);
    expect(group.getObjectByName('str_freeze')).toBeDefined();
    const frozen = {
      ...target, id: 1, radius: 16, scale: 1, statuses: { freezeMs: 1000, petrifyMs: 0 },
    } as BattleMonsterState;
    visuals.syncFrozenMonsters([frozen], 0.8);
    expect(loadSprite).toHaveBeenCalledExactlyOnceWith('sprites/fx_freeze.json', 0, 'assets/');
    const ice = group.getObjectByName('frozen-monster-ice') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
    expect(ice.position.toArray()).toEqual([190, 17, 20]);
    expect(ice.scale.x).toBeCloseTo(0.45);
    expect(ice.material.opacity).toBeCloseTo(0.68);

    visuals.syncFrozenMonsters([{ ...frozen, statuses: { ...frozen.statuses, freezeMs: 0 } }], 1);
    expect(group.getObjectByName('frozen-monster-ice')).toBeUndefined();
    visuals.syncFrozenMonsters([frozen], 1);
    visuals.syncFrozenMonsters([], 1);
    expect(group.getObjectByName('frozen-monster-ice')).toBeUndefined();
  } finally {
    visuals.dispose();
  }
  expect(group.children).toHaveLength(0);
});


it.each([
  ['fx_mammonite', 'str_maemor'],
  ['fx_cart_revolution', 'str_cartrevolution'],
])('%s 使用原作 STR 資源', (fx, id) => {
  const group = new THREE.Group();
  const manifest = { str: { [id]: `str/${id}/str.json` } } as unknown as AssetManifest;
  const load = vi.spyOn(sharedStrLoader, 'loadAnimation').mockResolvedValue({
    id, data: { fps: 60, maxKey: 1, layers: [] }, images: [],
  });
  const effects = new MageSkillVisuals(group, manifest, () => 0, new THREE.PerspectiveCamera());
  const point = { x: 40, y: 50 };
  effects.add({ type: 'fx', ...point, fx, radius: 50 }, point);
  expect(load).toHaveBeenCalledWith(expect.anything(), id);
  effects.dispose();
});

it('火牆接觸命中時載入原作火焰 STR', () => {
  const id = 'str_firehit1';
  const manifest = { str: { [id]: `str/${id}/str.json` } } as unknown as AssetManifest;
  const load = vi.spyOn(sharedStrLoader, 'loadAnimation').mockResolvedValue({
    id, data: { fps: 60, maxKey: 1, layers: [] }, images: [],
  });
  const effects = new MageSkillVisuals(new THREE.Group(), manifest, () => 0, new THREE.PerspectiveCamera());
  effects.addImpact({ type: 'damage', x: 40, y: 50, amount: 20, crit: false, isPlayerTarget: false, skillId: 'fire_wall', element: 'fire' });
  expect(load).toHaveBeenCalledWith(expect.anything(), id);
  effects.dispose();
});


it('箭雨風暴的命中效果使用原作透鏡貼圖', () => {
  const manifest = { fxTextures: { tex_lens1: 'fxtex/tex_lens1.png', tex_lens2: 'fxtex/tex_lens2.png' } } as unknown as AssetManifest;
  const load = vi.spyOn(THREE.TextureLoader.prototype, 'load').mockReturnValue(new THREE.Texture());
  const effects = new MageSkillVisuals(new THREE.Group(), manifest, () => 0, new THREE.PerspectiveCamera());
  effects.addImpact({ type: 'damage', x: 40, y: 50, amount: 20, crit: false, isPlayerTarget: false,
    skillId: 'arrow_shower', element: 'neutral' });
  expect(load.mock.calls.map(([url]) => url)).toEqual(['assets/fxtex/tex_lens1.png', 'assets/fxtex/tex_lens2.png']);
  effects.dispose();
});
