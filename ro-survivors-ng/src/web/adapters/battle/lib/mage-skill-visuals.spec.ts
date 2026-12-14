import * as THREE from '@renderer/testing';
import { afterEach, expect, it, vi } from 'vitest';
import { sharedSpriteLoader, sharedStrLoader, type AssetManifest, type StrAnimationAsset } from '@web/adapters/assets';
import type { BattleMonsterState, BattleZoneState } from '@game/stages';
import { MageSkillVisuals, mageBoltPose, mageSoulPose } from './battle-visuals';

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
  expect(mageSoulPose(source, target, 0, 0.5)).toEqual({ x: 64, y: 138, height: 37.5 });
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

it('二連矢兩發沿相反曲線飛行，並使用原作箭圖集', async () => {
  const group = new THREE.Group();
  const manifest = { sprites: { fx_arrow: 'sprites/fx_arrow.json' } } as unknown as AssetManifest;
  const image = document.createElement('canvas');
  const load = vi.spyOn(sharedSpriteLoader, 'load').mockResolvedValue({
    image, data: { actions: {}, frames: [[0, 0, 8, 8, 4, 4], [0, 0, 8, 8, 4, 4], [0, 0, 30, 8, 15, 4]] },
  });
  const visuals = new MageSkillVisuals(group, manifest, () => 0, new THREE.PerspectiveCamera());
  await Promise.resolve();
  await Promise.resolve();
  const source = { x: 0, y: 0 };
  const event = { type: 'fx', ...source, radius: 0, targetX: 150, targetY: 0, durationMs: 130 } as const;
  visuals.add({ ...event, fx: 'fx_double_strafe_left' }, source);
  visuals.add({ ...event, fx: 'fx_double_strafe_right' }, source);
  visuals.update(65, 1);
  visuals.update(0, 1);
  const [left, right] = group.children;
  expect(load).toHaveBeenCalledWith('sprites/fx_arrow.json', 0, 'assets/');
  expect(left?.position.x).toBe(75);
  expect(right?.position.x).toBe(75);
  expect(left!.position.z).toBeLessThan(0);
  expect(right!.position.z).toBeGreaterThan(0);
  visuals.dispose();
});

it('盾牌衝擊成形時，即使角色橫向施放仍看得到盾面', () => {
  const group = new THREE.Group();
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(60, 140, 300);
  const visuals = new MageSkillVisuals(group, { fxTextures: {} } as AssetManifest, () => 0, camera);
  const player = { x: 0, y: 0 };
  visuals.add({ type: 'fx', ...player, radius: 50, fx: 'fx_shield_bash_form', durationMs: 500,
    targetX: 60, targetY: 0 }, player);
  visuals.update(250, 1);
  visuals.update(0, 1);
  const shield = group.getObjectByName('shield-bash-model');
  expect(shield?.position.toArray()).toEqual([60, 39, 0]);
  expect(shield?.rotation.y).toBeCloseTo(Math.PI / 3);
  visuals.dispose();
});

it('投石載入原作石頭貼圖並自轉，衝鋒箭以方向性飛行尾跡呈現', () => {
  const group = new THREE.Group();
  const manifest = { fxTextures: { tex_stone: 'fxtex/tex_stone.png', tex_pok3: 'fxtex/tex_pok3.png' } } as unknown as AssetManifest;
  const load = vi.spyOn(THREE.TextureLoader.prototype, 'load').mockReturnValue(new THREE.Texture(document.createElement('img')));
  const visuals = new MageSkillVisuals(group, manifest, () => 0, new THREE.PerspectiveCamera());
  const common = { x: 60, y: 42, vx: 300, vy: 0, angle: 0, owner: 'player', radius: 18,
    ttlMs: 900, maxTtlMs: 1000, pierceLeft: 1 } as const;
  visuals.syncSkillProjectiles([
    { ...common, id: 1, skillId: 'throw_stone', fx: 'fx_throw_stone' },
    { ...common, id: 2, skillId: 'arrow_repel', fx: 'fx_arrow_repel' },
  ], 1);
  const stone = group.getObjectByName('throw-stone-flight') as THREE.Sprite;
  expect(load).toHaveBeenCalledWith('assets/fxtex/tex_stone.png');
  expect(stone.material.rotation).toBe(1);
  expect(group.getObjectByName('arrow-repel-flight')?.position.toArray()).toEqual([60, 27, 42]);
  visuals.add({ type: 'fx', fx: 'fx_arrow_repel_hit', x: 60, y: 42, targetX: 100, targetY: 42,
    radius: 40, durationMs: 220 }, common);
  expect(load).toHaveBeenCalledWith('assets/fxtex/tex_pok3.png');
  visuals.syncSkillProjectiles([], 1);
  expect(visuals.hasSkillProjectile(1)).toBe(false);
  expect(visuals.hasSkillProjectile(2)).toBe(false);
  visuals.dispose();
  expect(group.children).toHaveLength(0);
});

it('聖光球與地面技能使用區域位置並在到期後回收', () => {
  const group = new THREE.Group();
  const manifest = { fxTextures: { tex_alpha_down: 'fxtex/tex_alpha_down.png' } } as unknown as AssetManifest;
  const load = vi.spyOn(THREE.TextureLoader.prototype, 'load').mockReturnValue(new THREE.Texture(document.createElement('img')));
  const visuals = new MageSkillVisuals(group, manifest, () => 0, new THREE.PerspectiveCamera());
  const zones: BattleZoneState[] = ['ruwach', 'signum_crucis', 'aqua_benedicta', 'caltrops'].map((skillId, index) => ({
    skillId, fx: `fx_${skillId}`, id: index + 1, x: 80, y: 42, owner: 'player',
    kind: skillId === 'ruwach' ? 'orbit' : 'ground', radius: 60, ttlMs: 900, maxTtlMs: 1000,
  }));
  visuals.syncSkillZones(zones, 1);
  expect(load).toHaveBeenCalledWith('assets/fxtex/tex_alpha_down.png');
  expect(group.getObjectByName('ruwach-orb')?.position.toArray()).toEqual([80, 28, 42]);
  for (const name of ['signum_crucis-ground', 'aqua_benedicta-ground', 'caltrops-ground']) {
    expect(group.getObjectByName(name)?.position.toArray()).toEqual([80, 3, 42]);
  }
  visuals.syncSkillZones([], 1);
  expect(group.children).toHaveLength(0);
  visuals.dispose();
});

it('劍舞五把劍與治療雙環會跟隨角色，怒爆播放兩層原作貼圖', () => {
  const group = new THREE.Group();
  const manifest = { fxTextures: {
    tex_ring_white: 'fxtex/tex_ring_white.png', tex_ring_yellow: 'fxtex/tex_ring_yellow.png', tex_bigbang: 'fxtex/tex_bigbang.png',
  } } as unknown as AssetManifest;
  const load = vi.spyOn(THREE.TextureLoader.prototype, 'load').mockReturnValue(new THREE.Texture());
  const visuals = new MageSkillVisuals(group, manifest, () => 11, new THREE.PerspectiveCamera());
  const player = { x: 60, y: 42 };
  for (const fx of ['fx_sword_dance_cast', 'fx_heal_column', 'fx_magnum_cast', 'fx_magnum']) {
    visuals.add({ type: 'fx', ...player, radius: 80, fx, durationMs: 750 }, player);
  }
  expect(group.children.filter((child) => child.name === 'sword-dance-blade')).toHaveLength(5);
  expect(group.children.filter((child) => child.name === 'heal-column')).toHaveLength(2);
  expect(group.children.filter((child) => child.name === 'magnum-blast-layer')).toHaveLength(2);
  expect(load.mock.calls.map(([url]) => url)).toEqual([
    'assets/fxtex/tex_ring_white.png', 'assets/fxtex/tex_ring_yellow.png', 'assets/fxtex/tex_bigbang.png',
  ]);
  visuals.updatePlayerPoint({ x: 75, y: 50 });
  visuals.update(100, 1);
  visuals.update(0, 1);
  expect(group.getObjectByName('heal-column')?.position.toArray()).toEqual([75, 137, 50]);
  visuals.dispose();
});

it('刀刃波與目標命中的 STR 分開，落星出手沿用 tex_pok3', () => {
  const group = new THREE.Group();
  const manifest = {
    fxTextures: { tex_pok3: 'fxtex/tex_pok3.png' },
    str: { str_dkb1: 'str/str_dkb1/str.json', str_dkhit: 'str/str_dkhit/str.json' },
  } as unknown as AssetManifest;
  const loadTexture = vi.spyOn(THREE.TextureLoader.prototype, 'load').mockReturnValue(new THREE.Texture());
  const loadStr = vi.spyOn(sharedStrLoader, 'loadAnimation').mockResolvedValue({
    id: 'test', data: { fps: 60, maxKey: 1, layers: [] }, images: [],
  });
  const visuals = new MageSkillVisuals(group, manifest, () => 0, new THREE.PerspectiveCamera());
  const player = { x: 60, y: 42 };
  visuals.add({ type: 'fx', ...player, radius: 80, fx: 'fx_fan_of_knives' }, player);
  expect(loadStr.mock.calls.map(([, id]) => id)).toEqual(['str_dkb1']);
  visuals.addImpact({ type: 'damage', x: 300, y: 50, amount: 10, crit: false, isPlayerTarget: false, skillId: 'fan_of_knives' });
  expect(loadStr.mock.calls.map(([, id]) => id)).toEqual(['str_dkb1', 'str_dkhit']);
  visuals.add({ type: 'fx', ...player, radius: 40, fx: 'fx_falling_star_cast', durationMs: 400 }, player);
  expect(loadTexture).toHaveBeenCalledWith('assets/fxtex/tex_pok3.png');
  visuals.dispose();
});

it.each([125, 400])('聖靈召喚素材在 %d 毫秒後就緒時，軌跡沿用出手時鐘', async (delay) => {
  const group = new THREE.Group();
  const manifest = { sprites: { fx_particle1: 'sprites/fx_particle1.json' }, fxTextures: {} } as unknown as AssetManifest;
  let resolveAsset!: (asset: Awaited<ReturnType<typeof sharedSpriteLoader.load>>) => void;
  const assetReady = new Promise<Awaited<ReturnType<typeof sharedSpriteLoader.load>>>((resolve) => {
    resolveAsset = resolve;
  });
  vi.spyOn(sharedSpriteLoader, 'load').mockReturnValue(assetReady);
  const visuals = new MageSkillVisuals(group, manifest, () => 0, new THREE.PerspectiveCamera());
  const source = { x: 0, y: 0 };
  const target = { x: 240, y: 0 };
  try {
    visuals.add({ ...target, type: 'fx', fx: 'fx_soul_strike', radius: 40, durationMs: 250 }, source);
    visuals.update(delay, 1);
    resolveAsset({
      image: new Image(32, 32),
      data: { image: 'particle.png', frames: [[0, 0, 32, 32, 16, 16]],
        actions: { a0: { delay: 20, dirs: [[0]], sounds: {} } } },
    });
    await assetReady;
    await Promise.resolve();
    await Promise.resolve();
    visuals.update(0, 1);

    if (delay >= 330) {
      expect(group.children).toHaveLength(0);
    } else {
      const lead = group.children[0]!;
      expect(lead.visible).toBe(true);
      for (const particle of group.children) {
        expect(particle).toMatchObject({ renderOrder: 1, material: { depthTest: true, depthWrite: false } });
      }
      expect(group.children[4]).toMatchObject({ material: { opacity: expect.closeTo(0.56) } });
      expect(lead.position.x).toBeCloseTo(mageSoulPose(source, target, 0, 0.5).x);
      visuals.update(205, 1);
      visuals.update(0, 1);
      expect(group.children).toHaveLength(0);
    }
  } finally {
    visuals.dispose();
  }
});

it('連續普攻重用一組光芒，重疊命中分開顯示，離場釋放所有材質', () => {
  const manifest = { fxTextures: { tex_lens1: 'lens1.png', tex_lens2: 'lens2.png' } } as unknown as AssetManifest;
  vi.spyOn(THREE.TextureLoader.prototype, 'load').mockReturnValue(new THREE.Texture());
  const group = new THREE.Group();
  const effects = new MageSkillVisuals(group, manifest, () => 0, new THREE.PerspectiveCamera());
  const hit = { type: 'damage', x: 40, y: 50, amount: 20, crit: false, isPlayerTarget: false, skillId: 'atk_sword' } as const;
  effects.addImpact(hit);
  const first = group.getObjectByName('skill-hit-lens') as THREE.Sprite;
  const release = vi.spyOn(first.material, 'dispose');
  effects.update(350, 1);
  effects.update(1, 1);
  expect(first.parent).toBeNull();
  expect(release).not.toHaveBeenCalled();
  effects.addImpact(hit);
  expect(group.getObjectByName('skill-hit-lens')).toBe(first);
  effects.addImpact(hit);
  const rays = group.children.filter(child => child.name === 'skill-hit-lens') as THREE.Sprite[];
  expect(rays).toHaveLength(16);
  const otherRelease = vi.spyOn(rays[8]!.material, 'dispose');
  effects.update(350, 1);
  effects.update(1, 1);
  expect(release).toHaveBeenCalledOnce();
  expect(otherRelease).not.toHaveBeenCalled();
  effects.dispose();
  effects.dispose();
  expect(otherRelease).toHaveBeenCalledOnce();
});

it('命中光芒暖機不顯示精靈，首擊重用材質且保留原始方向與離場清理', () => {
  const manifest = { fxTextures: { tex_lens1: 'lens1.png', tex_lens2: 'lens2.png' } } as unknown as AssetManifest;
  const load = vi.spyOn(THREE.TextureLoader.prototype, 'load').mockReturnValue(new THREE.Texture());
  const group = new THREE.Group();
  const effects = new MageSkillVisuals(group, manifest, () => 0, new THREE.PerspectiveCamera());
  const source = effects.prepareHitLens()!;
  const release = vi.spyOn(source.material, 'dispose');
  expect(source.parent).toBeNull();
  expect(source.visible).toBe(false);
  expect(source.material.map).toBeTruthy();
  expect(effects.prepareHitLens()).toBe(source);
  effects.addImpact({ type: 'damage', x: 40, y: 50, amount: 20, crit: false, isPlayerTarget: false, skillId: 'atk_sword' });
  expect(load).toHaveBeenCalledTimes(2);
  expect(group.getObjectByName('skill-hit-lens')).toBe(source);
  expect(source.material.rotation).toBeCloseTo(-8 * Math.PI / 180);
  effects.dispose();
  expect(release).toHaveBeenCalledOnce();
  expect(effects.prepareHitLens()).toBeUndefined();
});
