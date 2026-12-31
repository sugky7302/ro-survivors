import { afterEach, describe, expect, it, vi } from 'vitest';
import { testDamageNumberOptions } from './battle-scene-test-numbers';
import { castingProgress, shakeOffset } from '@renderer';
import {
  type BattleEvent, type BattleMonsterState, type BattleState, createRuntimeSkillSlot, toPublicSkillSlot,
} from '@game/stages';
import type { AssetManifest, SpriteAsset } from '@web/adapters/assets';
import { BattleScene } from './battle-visuals';
import { Raycaster, Vector3, type BufferGeometry, type Mesh, type MeshBasicMaterial, type WebGLRenderer } from '@renderer/testing';

const manifest = { maps: {}, sprites: {}, icons: {}, items: {}, fxTextures: {} } as AssetManifest;
const emptyState = {
  player: { x: 100, y: 100 },
  projectiles: [],
  zones: [],
  monsters: [],
  pickups: [],
} as unknown as BattleState;

/** 建立帶有替身繪圖器的場景，供測試場景事件及 DOM 提示。 */
async function createScene(notice?: HTMLElement): Promise<BattleScene> {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 404 })));
  const renderer = {
    setPixelRatio: vi.fn(),
    setClearColor: vi.fn(),
    render: vi.fn(),
    dispose: vi.fn(),
  } as unknown as WebGLRenderer;
  const scene = new BattleScene(document.createElement('canvas'), manifest, 'prt_fild08', testDamageNumberOptions, undefined, {
    createRenderer: () => renderer,
  }, undefined, notice);
  await scene.ready.catch(() => undefined);
  return scene;
}

describe('BattleScene 畫面設定', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('多重施放事件設定提示文字和品質標記，提示到期後隱藏', async () => {
    const notice = document.createElement('span');
    notice.hidden = true;
    const scene = await createScene(notice);
    scene.translator = (key) => ({
      'battle.multiCast.triple': '三重',
      'battle.multiCast.quadruple': '四重',
    } as Record<string, string>)[key] ?? key;
    const running = { ...emptyState, phase: 'running' } as const;
    try {
      scene.render(running, [{ type: 'multi_cast', count: 3 }], undefined, { deltaMs: 16, speed: 1 });
      expect(notice.hidden).toBe(false);
      expect(notice.textContent).toBe('三重');
      expect(notice.dataset['count']).toBe('3');
      scene.render(running, [{ type: 'multi_cast', count: 4 }], undefined, { deltaMs: 16, speed: 1 });
      expect(notice.textContent).toBe('四重');
      expect(notice.dataset['count']).toBe('4');
      scene.render(running, [], undefined, { deltaMs: 950, speed: 1 });
      expect(notice.hidden).toBe(true);
    } finally {
      scene.dispose();
    }
  });

  it('機關讀條獨立於技能詠唱，離開機關立即移除金色列', async () => {
    const scene = await createScene();
    try {
      const state = {
        ...emptyState, player: {
          ...emptyState.player,
          skills: [toPublicSkillSlot({
            ...createRuntimeSkillSlot('fire_wall', false), castingMs: 250, castingTotalMs: 1000,
          })],
        },
      } as BattleState;
      const root = scene['world'].sceneRef;
      const timing = { deltaMs: 16, speed: 1 };
      scene.render(state, [], { actors: [], mechanism: { x: 100, y: 100, progress: 0.5 } }, timing);
      const lock = root.getObjectByName('mechanism-progress')!;
      const skill = root.getObjectByName('cast-progress')!;
      expect(lock.children[1]!.scale.x).toBe(23);
      expect(((lock.children[1] as Mesh).material as MeshBasicMaterial).color.getHex()).toBe(0xffc239);
      expect(skill.children[1]!.scale.x).toBe(34.5);
      expect(skill.position.y).toBeGreaterThan(lock.position.y);
      scene.render(state, [], { actors: [] }, timing);
      expect(root.getObjectByName('mechanism-progress')).toBeUndefined();
      expect(skill.position.y).toBe(lock.position.y);
    } finally {
      scene.dispose();
    }
  });

  it('以執行中的技能計時繪出原作比例的詠唱條，結束後依呈現時間淡出', async () => {
    const scene = await createScene();
    try {
      const base = {
        ...emptyState, player: {
          ...emptyState.player,
          skills: [toPublicSkillSlot({
            ...createRuntimeSkillSlot('fire_wall', false), castingMs: 500, castingTotalMs: 1000,
          })],
        },
      } as BattleState;
      scene.render(base, [], undefined, { deltaMs: 16, speed: 1 });
      const group = scene['world'].sceneRef.getObjectByName('cast-progress');
      expect(group?.children[1]?.scale.x).toBe(23);
      expect(castingProgress({ castingMs: 250, castingTotalMs: 1000 })).toBe(0.75);
      expect(castingProgress({ castingMs: 0, castingTotalMs: 1000 })).toBeUndefined();

      scene.render(emptyState, [], undefined, { deltaMs: 0, speed: 1 });
      expect(scene['world'].sceneRef.getObjectByName('cast-progress')).toBe(group);
      scene.render(emptyState, [], undefined, { deltaMs: 180, speed: 1 });
      expect(scene['world'].sceneRef.getObjectByName('cast-progress')).toBeUndefined();
    } finally {
      scene.dispose();
    }
  });

  it('波利沿斜坡站立，地形深度測試仍啟用', async () => {
    const scene = await createScene();
    const image = document.createElement('canvas');
    image.width = image.height = 32;
    const asset = {
      image, data: { frames: [[0, 0, 32, 32, 16, 25]], actions: { idle: { dirs: [[0]], delay: 100 } } },
    } as unknown as SpriteAsset;
    scene['monsterVisuals']['monsterAssets'].set('poring', asset);
    const monster = {
      id: 7, sprite: 'poring', tier: 'normal', scale: 1, elite: false, enraged: false,
      x: 120, y: 100, vx: 0, vy: 0, facingX: 1, hitFlashMs: 0, statuses: {}, radius: 15,
    } as BattleMonsterState;
    vi.spyOn(scene['terrain']!, 'heightAt').mockImplementation(x => (x < 110 ? -32 : -64));
    try {
      const behind = { ...monster, id: 8, y: 65 };
      scene.render({ ...emptyState, monsters: [monster, behind] }, []);
      const view = scene['monsterVisuals']['monsterBillboards'].get(7)!;
      const mesh = view.billboard.object3d;
      const bottom = mesh.geometry.getAttribute('position').getY(3);
      expect(mesh.localToWorld(new Vector3(0, bottom, 0)).y).toBeGreaterThan(-64);
      expect(mesh.rotation.x).toBe(0);
      const other = scene['monsterVisuals']['monsterBillboards'].get(8)!.billboard.object3d;
      const material = mesh.material as MeshBasicMaterial;
      const camera = scene['world'].cameraRef;
      expect(mesh.position.clone().sub(view.groundAnchor).dot(camera.getWorldDirection(new Vector3()))).toBeCloseTo(-28);
      expect(mesh.renderOrder).toBe(2);
      expect(other.renderOrder).toBe(2);
      expect(other.position.clone().project(camera).z).toBeGreaterThan(mesh.position.clone().project(camera).z);
      expect(material.depthTest).toBe(true);
      expect(material.depthWrite).toBe(false);
      expect(material.forceSinglePass).toBe(true);
      expect(other.material).toBe(material);
      expect(scene['monsterVisuals']['monsterAtlases'].size).toBe(1);

      const sharedMap = material.map!;
      const disposal = vi.spyOn(sharedMap, 'dispose');
      scene.render({ ...emptyState, monsters: [monster, { ...behind, bossOpacity: 0.5 }] }, []);
      expect(other.material).not.toBe(material);
      expect((other.material as MeshBasicMaterial).map).toBe(sharedMap);
      expect(material.opacity).toBe(1);
      scene.render({ ...emptyState, monsters: [monster] }, []);
      expect(disposal).not.toHaveBeenCalled();
      scene.dispose();
      expect(disposal).toHaveBeenCalledOnce();
    } finally {
      scene.dispose();
    }
  });

  it('混合光球與法杖時保留專用網格，切換透明度後移除舊批次的可見實例', async () => {
    const scene = await createScene();
    const shot = {
      id: 1, skillId: 'test', owner: 'monster', x: 190, y: 110,
      vx: 520, vy: 0, radius: 6, angle: 0, pierceLeft: 0, ttlMs: 100, maxTtlMs: 100, fx: 'test',
    } as const;
    const rod = { ...shot, id: 3, skillId: 'atk_rod', owner: 'player' } as const;
    const state = { ...emptyState, projectiles: [shot, { ...shot, id: 2 }, rod] };
    try {
      scene.render(state, []);
      const batch = scene['world'].sceneRef.getObjectByName('battle-projectile-batch')!;
      expect(batch).toMatchObject({ visible: true, count: 2 });
      expect(scene['projectileMeshes'].size).toBe(1);
      expect(scene['projectileMeshes'].get(3)?.name).toBe('rod-projectile');

      scene.applyDisplaySettings({ screenShake: true, fxOpacity: 0.4 });
      scene.render(state, []);
      expect(batch).toMatchObject({ visible: false, count: 0 });
      expect(scene['projectileMeshes'].size).toBe(3);
      expect(scene['projectileMeshes'].get(1)?.material).toMatchObject({
        opacity: 0.4, transparent: true, depthWrite: false,
      });

      // 倒轉時同一個 id 可能代表另一種投射物。
      scene.render({ ...emptyState, projectiles: [{ ...shot, id: 3 }] }, []);
      expect(scene['projectileMeshes'].get(3)?.geometry.type).toBe('SphereGeometry');
      scene.render(emptyState, []);
      expect(scene['projectileMeshes'].size).toBe(0);
    } finally {
      scene.dispose();
    }
  });

  it('弓系普攻在混合批次仍保留箭身，箭頭沿畫面中的飛行方向旋轉', async () => {
    const scene = await createScene();
    const shot = {
      id: 1, skillId: 'atk_bow', owner: 'player', x: 190, y: 110,
      vx: 700, vy: 0, radius: 10, angle: 0, pierceLeft: 0, ttlMs: 900, maxTtlMs: 1100, fx: 'fx_atk_bow',
    } as const;
    const other = { ...shot, id: 2, owner: 'monster' } as const;
    try {
      for (const [vx, vy] of [[700, 0], [-420, 560], [0, -700], [-700, 0]]) {
        scene.render({ ...emptyState, projectiles: [{ ...shot, vx, vy }, other] }, []);
        const mesh = scene['projectileMeshes'].get(1);
        expect(mesh?.name).toBe('bow-projectile');
        expect(mesh!.position.x).toBe(shot.x);
        expect(mesh!.position.z).toBe(shot.y);
        expect(mesh!.position.y).toBeGreaterThan(0);
        const camera = scene['world'].cameraRef;
        const velocity = new Vector3(vx, 0, vy).applyQuaternion(camera.quaternion.clone().invert());
        velocity.z = 0;
        const tip = new Vector3(1, 0, 0).applyQuaternion(mesh!.quaternion).applyQuaternion(camera.quaternion.clone().invert());
        expect(tip.dot(velocity.normalize())).toBeCloseTo(1, 5);
        expect(scene['world'].sceneRef.getObjectByName('battle-projectile-batch')).toMatchObject({ count: 1 });
      }
      scene.applyDisplaySettings({ screenShake: false, fxOpacity: 0.4 });
      scene.render({ ...emptyState, projectiles: [shot] }, []);
      const arrow = scene['projectileMeshes'].get(1)!;
      expect(arrow.material.opacity).toBeCloseTo(0.4);
      expect(arrow.material.map).not.toBeNull();
      expect(arrow.geometry.type).toBe('PlaneGeometry');
      scene.render({ ...emptyState, projectiles: [{ ...shot, skillId: 'atk_rod' }] }, []);
      expect(scene['projectileMeshes'].get(1)?.name).toBe('rod-projectile');
      scene.render(emptyState, []);
      expect(scene['projectileMeshes'].size).toBe(0);
    } finally {
      scene.dispose();
    }
  });

  it('心神凝聚只在施放時爆發，準星依實際增益跟隨角色並支援暫停、重施與淡出', async () => {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    const scene = await createScene();
    const event = { type: 'fx', x: 100, y: 100, radius: 70, fx: 'str_concentration' } as const;
    const buff = { id: 'agiDex', value: 0.12, durationMs: 10000, remainingMs: 7000, stacks: 1 };
    const state = { ...emptyState, phase: 'running', player: { ...emptyState.player, buffs: [buff] } } as const;
    const world = scene['world'].sceneRef;
    try {
      scene.render(state, [], undefined, { deltaMs: 120, speed: 1 });
      const group = world.getObjectByName('concentration')!;
      const aura = group.getObjectByName('concentration-aura') as Mesh<BufferGeometry, MeshBasicMaterial>;
      const wave = group.getObjectByName('concentration-wave') as Mesh<BufferGeometry, MeshBasicMaterial>;
      const sparks = group.getObjectByName('concentration-sparks')!;
      expect(aura.visible).toBe(true);
      expect(aura.material.depthTest).toBe(true);
      expect(aura.material.depthWrite).toBe(false);
      expect(wave.visible).toBe(false);
      expect(sparks.visible).toBe(false);
      scene.render(state, [event], undefined, { deltaMs: 100, speed: 1 });
      expect(sparks).toMatchObject({ visible: true, count: 36 });
      expect(wave.scale.x).toBeCloseTo(64 * (1.5 - 1.3 * (550 / 650) ** 3));
      const rotation = aura.rotation.y;
      const radius = wave.scale.x;
      scene.render({ ...state, phase: 'paused' }, [], undefined, { deltaMs: 900, speed: 1 });
      expect(wave.scale.x).toBe(radius);
      expect(aura.rotation.y).toBe(rotation);
      scene.render({ ...state, player: { ...state.player, x: 150 } }, [], undefined, { deltaMs: 50, speed: 2 });
      expect(group.position.x).toBe(150);
      expect(wave.scale.x).toBeGreaterThan(radius);
      expect(aura.rotation.y).toBeCloseTo(rotation + 0.08);
      scene.applyDisplaySettings({ screenShake: false, fxOpacity: 0.5, fxQuality: 'low' });
      scene.render(state, [event], undefined, { deltaMs: 100, speed: 1 });
      expect(world.getObjectsByProperty('name', 'concentration')).toHaveLength(1);
      expect(wave.scale.x).toBe(radius);
      expect(sparks).toMatchObject({ count: 12 });
      expect(wave.material.opacity).toBeCloseTo(0.5 * 0.85 * 550 / 650);
      scene.render(state, [], undefined, { deltaMs: 550, speed: 1 });
      expect(wave.visible).toBe(false);
      expect(sparks.visible).toBe(false);
      const oldOpacity = aura.material.opacity;
      const inactive = { ...state, player: { ...state.player, buffs: [] } };
      scene.render(inactive, [], undefined, { deltaMs: 100, speed: 1 });
      expect(aura.material.opacity).toBeGreaterThan(0);
      expect(aura.material.opacity).toBeLessThan(oldOpacity);
      scene.render(inactive, [], undefined, { deltaMs: 700, speed: 1 });
      expect(group.visible).toBe(false);
      scene.render(state, [event], undefined, { deltaMs: 60, speed: 1 });
      scene.render({ ...state, player: { ...state.player, dead: true } }, [], undefined, { deltaMs: 60, speed: 1 });
      expect(group.visible).toBe(false);
    } finally {
      scene.dispose();
    }
    expect(world.getObjectByName('concentration')).toBeUndefined();
  });

  it('減少動態效果時只淡入靜止的心神凝聚準星與偵測範圍，離場時釋放紋理', async () => {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const scene = await createScene();
    const buff = { id: 'agiDex', value: 0.12, durationMs: 10000, remainingMs: 9900, stacks: 1 };
    const state = { ...emptyState, phase: 'running', player: { ...emptyState.player, buffs: [buff] } } as const;
    const released = vi.fn();
    try {
      scene.render(state, [{ type: 'fx', x: 100, y: 100, radius: 70, fx: 'str_concentration' }],
        undefined, { deltaMs: 80, speed: 1 });
      const group = scene['world'].sceneRef.getObjectByName('concentration')!;
      const aura = group.getObjectByName('concentration-aura') as Mesh<BufferGeometry, MeshBasicMaterial>;
      aura.material.map!.addEventListener('dispose', released);
      expect(group.getObjectByName('concentration-sparks')?.visible).toBe(false);
      expect(group.getObjectByName('concentration-wave')?.scale.x).toBe(96);
      expect(aura.rotation.y).toBe(0);
      expect(aura.scale.x).toBeCloseTo(64 * 0.72);
      scene.applyDisplaySettings({ screenShake: false, fxOpacity: 0 });
      scene.render(state, [], undefined, { deltaMs: 120, speed: 1 });
      expect(group.visible).toBe(false);
    } finally {
      scene.dispose();
    }
    expect(released).toHaveBeenCalledTimes(1);
  });

  it('法杖光球使用原作雙色紋理與離地高度，保持原有投射物的位置', async () => {
    const scene = await createScene();
    const projectile = {
      id: 1, skillId: 'atk_rod', owner: 'player', x: 190, y: 110,
      vx: 520, vy: 0, radius: 10, angle: 0, pierceLeft: 0, ttlMs: 100, maxTtlMs: 100, fx: 'fx_atk_rod',
    } as const;
    try {
      scene.render({ ...emptyState, projectiles: [projectile] }, []);
      const mesh = scene['projectileMeshes'].get(1)!;
      expect(mesh.name).toBe('rod-projectile');
      expect(mesh.geometry.type).toBe('PlaneGeometry');
      expect(mesh.material.map).not.toBeNull();
      expect(mesh.position.x).toBe(projectile.x);
      expect(mesh.position.z).toBe(projectile.y);
      expect(mesh.position.y).toBeGreaterThan(35);
    } finally {
      scene.dispose();
    }
  });

  it('關閉震動後同一事件不偏移鏡頭，重新開啟後恢復', async () => {
    const scene = await createScene();
    vi.spyOn(performance, 'now').mockReturnValue(100);
    const shake: BattleEvent = { type: 'shake', durationMs: 200, magnitude: 14 };
    const camera = scene['world'].cameraRef;
    try {
      scene.render(emptyState, []);
      const stable = camera.position.clone();
      scene.render(emptyState, [shake]);
      const shaking = camera.position.clone();
      expect(shaking.equals(stable)).toBe(false);
      scene.applyDisplaySettings({ screenShake: false, fxOpacity: 1 });
      scene.render(emptyState, [shake]);
      expect(camera.position.equals(stable)).toBe(true);
      scene.applyDisplaySettings({ screenShake: true, fxOpacity: 1 });
      scene.render(emptyState, []);
      expect(camera.position.equals(stable)).toBe(true);
      scene.render(emptyState, [shake]);
      expect(camera.position.equals(shaking)).toBe(true);
    } finally {
      scene.dispose();
    }
  });

  it('重疊震動分別取最長時間與最大幅度，到期後恢復穩定位置', async () => {
    const scene = await createScene();
    const now = vi.spyOn(performance, 'now').mockReturnValue(100);
    const camera = scene['world'].cameraRef;
    try {
      scene.render(emptyState, []);
      const stable = camera.position.clone();
      scene.render(emptyState, [
        { type: 'shake', durationMs: 180, magnitude: 3 },
        { type: 'shake', durationMs: 80, magnitude: 8 },
      ]);
      now.mockReturnValue(200);
      scene.render(emptyState, []);
      expect(camera.position.x - stable.x).toBeCloseTo(shakeOffset(200, 8).x);

      now.mockReturnValue(250);
      scene.render(emptyState, [{ type: 'shake', durationMs: 120, magnitude: 2 }]);
      for (const time of [310, 365]) {
        now.mockReturnValue(time);
        scene.render(emptyState, []);
        expect(camera.position.x - stable.x).toBeCloseTo(shakeOffset(time, 8).x);
      }
      now.mockReturnValue(375);
      scene.render(emptyState, []);
      expect(camera.position.equals(stable)).toBe(true);
    } finally {
      scene.dispose();
    }
  });

  it('暴擊震動依階級衰減並共用首領幅度上限，塔樓倍速不縮短脈衝', async () => {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    vi.spyOn(crypto, 'getRandomValues').mockImplementation((words) => words);
    const now = vi.spyOn(performance, 'now').mockReturnValue(100);
    const scene = await createScene();
    const crit = {
      type: 'damage', skillId: 'bash', x: 100, y: 100, crit: true, amount: 10, isPlayerTarget: false,
    } as const;
    const camera = scene['world'].cameraRef;
    const timing = { deltaMs: 16, speed: 4 };
    try {
      scene.render(emptyState, [], undefined, timing);
      const stable = camera.position.clone();
      scene.render(emptyState, [crit], undefined, timing);
      expect(camera.position.x - stable.x).toBeCloseTo(shakeOffset(100, 2).x);

      scene.render(emptyState, [{ ...crit, critTier: 5 }], undefined, timing);
      expect(camera.position.x - stable.x).toBeCloseTo(shakeOffset(100, 3.5).x);

      now.mockReturnValue(150);
      scene.render(emptyState, [crit], undefined, timing);
      expect(camera.position.x - stable.x).toBeCloseTo(shakeOffset(150, 1.75).x);

      now.mockReturnValue(200);
      scene.render(emptyState, [], undefined, timing);
      expect(camera.position.equals(stable)).toBe(true);

      scene.render(emptyState, [{ type: 'shake', durationMs: 30, magnitude: 20 }, crit], undefined, timing);
      expect(camera.position.distanceTo(stable)).toBeCloseTo(10);
      scene.render(emptyState, [], undefined, timing);
      expect(camera.position.x - stable.x).toBeCloseTo(shakeOffset(200, 2).x);
    } finally {
      scene.dispose();
    }
  });

  it('暴擊手機震動以實際時間節流，系統減少動態效果會同時關閉兩種震動', async () => {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    const motion = { matches: false };
    vi.stubGlobal('matchMedia', () => motion);
    const vibrate = vi.fn(() => true);
    vi.stubGlobal('navigator', { vibrate, userActivation: { hasBeenActive: true } });
    const now = vi.spyOn(performance, 'now').mockReturnValue(100);
    const scene = await createScene();
    const crit = {
      type: 'damage', skillId: 'bash', x: 100, y: 100, crit: true, amount: 10, isPlayerTarget: false,
    } as const;
    const camera = scene['world'].cameraRef;
    try {
      scene.render(emptyState, []);
      const stable = camera.position.clone();
      scene.render(emptyState, [crit, crit]);
      now.mockReturnValue(249);
      scene.render(emptyState, [crit]);
      expect(vibrate.mock.calls).toEqual([[18]]);
      now.mockReturnValue(250);
      scene.render(emptyState, [crit]);
      expect(vibrate.mock.calls).toEqual([[18], [18]]);
      expect(camera.position.equals(stable)).toBe(false);

      motion.matches = true;
      now.mockReturnValue(400);
      scene.render(emptyState, [crit, { type: 'shake', durationMs: 200, magnitude: 7 }]);
      expect(camera.position.equals(stable)).toBe(true);
      expect(vibrate).toHaveBeenCalledTimes(2);

      motion.matches = false;
      scene.applyDisplaySettings({ screenShake: true, fxOpacity: 1, criticalScreenShake: false, criticalVibration: false });
      scene.render(emptyState, [crit]);
      expect(camera.position.equals(stable)).toBe(true);
      expect(vibrate).toHaveBeenCalledTimes(2);
      scene.applyDisplaySettings({ screenShake: true, fxOpacity: 1, criticalVibration: true });
      vi.stubGlobal('navigator', {});
      expect(() => scene.render(emptyState, [crit])).not.toThrow();
    } finally {
      scene.dispose();
    }
  });

  it('選卡進場期間減少靜止背景重繪，進場後恢復原頻率', async () => {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    const scene = await createScene();
    const picker = { ...emptyState, phase: 'picker' } as const;
    const timing = { deltaMs: 0, visibleFrameMs: 1000 / 60, speed: 1 };
    try {
      scene.render(picker, [], undefined, timing);
      const draw = vi.spyOn(scene['world'], 'render');
      for (let frame = 0; frame < 4; frame++) scene.render(picker, [], undefined, timing);
      expect(draw).not.toHaveBeenCalled();
      scene.render(picker, [], undefined, timing);
      expect(draw).toHaveBeenCalledOnce();

      draw.mockClear();
      now.mockReturnValue(1500);
      scene.render(picker, [], undefined, timing);
      expect(draw).not.toHaveBeenCalled();
      scene.render(picker, [], undefined, timing);
      expect(draw).toHaveBeenCalledOnce();
    } finally {
      scene.dispose();
    }
  });

  it('死亡後一個固定步內開始化光。選卡時繼續，手動暫停時停止', async () => {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    const scene = await createScene();
    const image = document.createElement('canvas');
    image.width = image.height = 32;
    scene['monsterVisuals']['monsterAssets'].set('poring', {
      image, data: { frames: [[0, 0, 32, 32, 16, 25]], actions: { idle: { dirs: [[0]], delay: 100 } } },
    } as SpriteAsset);
    const normal = {
      id: 7, sprite: 'poring', tier: 'normal', scale: 1, x: 120, y: 100,
      vx: 0, vy: 0, facingX: 1, hitFlashMs: 0, statuses: {}, radius: 15,
    } as BattleMonsterState;
    const boss = { ...normal, id: 8, tier: 'mini', x: 160 } as const;
    const running = { ...emptyState, phase: 'running' } as const;
    const deaths: BattleEvent[] = [
      { type: 'monster_die', monsterId: 7, defId: 'poring', tier: 'normal', x: 123, y: 101 },
      { type: 'monster_die', monsterId: 8, defId: 'poring', tier: 'mini', x: 163, y: 101 },
    ];
    try {
      scene.render({ ...running, monsters: [normal, boss] }, []);
      const picker = { ...running, phase: 'picker' } as const;
      const firstFrame = { deltaMs: 0, visibleFrameMs: 1000 / 60, speed: 1 };
      scene.render(picker, deaths, undefined, firstFrame);
      const regular = scene['monsterVisuals']['monsterBillboards'].get(7)!;
      const head = scene['monsterVisuals']['monsterBillboards'].get(8)!;
      const anchor = regular.groundAnchor.clone();
      expect([anchor.x, anchor.z]).toEqual([123, 101]);
      expect(regular.material.opacity).toBe(1);
      expect(regular.flash.value).toBe(0);
      expect(scene['pickups']['cosmeticPhysics']?.bodyCount ?? 0).toBe(0);

      scene.render(picker, [], undefined, firstFrame);
      expect(regular.material.opacity).toBeLessThan(1);
      expect(regular.flash.value).toBeGreaterThan(0);

      const draw = vi.spyOn(scene['world'], 'render');
      const fadeClock = scene['deathFadeTimeMs'];
      scene.render(picker, [], undefined, firstFrame);
      expect(draw).not.toHaveBeenCalled();
      scene.render(picker, [], undefined, firstFrame);
      expect(draw).toHaveBeenCalledOnce();
      expect(scene['deathFadeTimeMs'] - fadeClock).toBeCloseTo(2 * firstFrame.visibleFrameMs);

      scene.render(running, [], undefined, { deltaMs: 300, speed: 2 });
      const fadeOpacity = regular.material.opacity;
      expect(fadeOpacity).toBeLessThan(1);
      expect(regular.flash.value).toBeGreaterThan(1);
      expect(regular.groundAnchor.equals(anchor)).toBe(true);
      scene.render({ ...running, phase: 'paused' }, [], undefined, { deltaMs: 1000, speed: 1 });
      expect(regular.material.opacity).toBe(fadeOpacity);

      scene.render(running, [], undefined, { deltaMs: 330, speed: 1 });
      expect(scene['monsterVisuals']['monsterBillboards'].has(7)).toBe(false);
      expect(head.material.opacity).toBeGreaterThan(0);
      expect(scene['monsterVisuals']['monsterBillboards'].get(8)).toBe(head);
      scene.render(running, [], undefined, { deltaMs: 150, speed: 1 });
      expect(scene['monsterVisuals']['monsterBillboards'].has(8)).toBe(false);
    } finally {
      scene.dispose();
    }
  });

  it('即時調整已存在與新產生的特效，保留頭目預警和戰利品樣式', async () => {
    vi.useFakeTimers();
    const scene = await createScene();
    const projectile = {
      id: 1, skillId: 'test', owner: 'player', x: 110, y: 100, vx: 1, vy: 0, radius: 6,
      angle: 0, pierceLeft: 0, ttlMs: 1000, maxTtlMs: 1000, fx: 'test',
    } as const;
    const boss = {
      id: 3, x: 135, y: 100, sprite: 'test', tier: 'mvp', elite: false, hitFlashMs: 0,
      telegraph: { x: 135, y: 100, radius: 40, remainingMs: 100, totalMs: 300 },
    } as BattleMonsterState;
    const state: BattleState = {
      ...emptyState,
      projectiles: [projectile],
      zones: [{
        id: 2, skillId: 'test', owner: 'player', x: 120, y: 100, radius: 16,
        ttlMs: 1000, maxTtlMs: 1000, kind: 'aoe', fx: 'test',
      }],
      monsters: [boss],
      pickups: [{ id: 4, kind: 'jewel', x: 140, y: 100, value: 1, magnetizing: false }],
    };
    const cast: BattleEvent = { type: 'fx', x: 120, y: 100, fx: 'test', radius: 16, strKey: 'test' };
    try {
      scene.render(state, [cast]);
      const effects = scene['effectLayer']['effects'];
      const [projectileMesh, zoneMesh, castMesh] = effects.keys();
      const material = projectileMesh.material as MeshBasicMaterial;
      const zone = zoneMesh.material as MeshBasicMaterial;
      const skill = castMesh.material as MeshBasicMaterial;
      const warning = scene['bossVisuals']['telegraphMeshes'].get(3)!.material as MeshBasicMaterial;
      const lootLayers = scene['pickups']['pickupBeams'].get(4)!['layers'];
      const lootOpacity = lootLayers.map(({ material }) => material.uniforms['beamOpacity']!.value);
      expect(warning.forceSinglePass).toBe(true);
      expect(warning.depthWrite).toBe(false);
      const warningOpacity = warning.opacity;
      expect(effects.size).toBe(3);
      expect(material.opacity).toBe(1);
      expect(material.depthWrite).toBe(true);
      expect(material.transparent).toBe(false);

      scene.applyDisplaySettings({ screenShake: true, fxOpacity: 0.5 });
      expect(material.opacity).toBe(0.5);
      expect(material.depthWrite).toBe(false);
      expect(material.transparent).toBe(true);
      expect(zone.opacity).toBeCloseTo(0.175);
      expect(skill.opacity).toBeCloseTo(0.25);
      expect(warning.opacity).toBe(warningOpacity);
      expect(lootLayers.map(({ material }) => material.uniforms['beamOpacity']!.value)).toEqual(lootOpacity);

      scene.applyDisplaySettings({ screenShake: true, fxOpacity: 0.2 });
      scene.render({ ...state, projectiles: [projectile, { ...projectile, id: 5 }] }, []);
      const newMaterial = scene['projectileMeshes'].get(5)!.material;
      expect(newMaterial.opacity).toBe(0.2);
      expect(zone.opacity).toBeCloseTo(0.07);
      expect(skill.opacity).toBeCloseTo(0.1);
      scene.applyDisplaySettings({ screenShake: true, fxOpacity: 1 });
      expect(newMaterial.opacity).toBe(1);
      expect(material.depthWrite).toBe(true);
      expect(material.transparent).toBe(false);
      expect(zone.opacity).toBeCloseTo(0.35);
      expect(skill.opacity).toBeCloseTo(0.5);

      const dispose = vi.spyOn(skill, 'dispose');
      vi.advanceTimersByTime(400);
      scene.render({ ...state, projectiles: [projectile, { ...projectile, id: 5 }] }, [], undefined, { deltaMs: 0, speed: 1 });
      expect(effects.has(castMesh)).toBe(true);
      expect(dispose).not.toHaveBeenCalled();
      scene.render({ ...state, projectiles: [projectile, { ...projectile, id: 5 }] }, [], undefined, { deltaMs: 200, speed: 2 });
      // 恢復不透明後兩枚光球由同一批次持有，特效層只剩區域網格。
      expect(effects.size).toBe(1);
      expect(effects.has(zoneMesh)).toBe(true);
      expect(scene['projectileMeshes'].size).toBe(0);
      expect(scene['world'].sceneRef.getObjectByName('battle-projectile-batch')).toMatchObject({ count: 2 });
      expect(dispose).toHaveBeenCalledOnce();
    } finally {
      scene.dispose();
    }
  });

  it('同一頭目的直線與扇形預警獨立繪製，並沿施放方向落在地面', async () => {
    const scene = await createScene();
    const area = { x: 100, y: 100, radius: 420, remainingMs: 100, totalMs: 300, fx: '' };
    const boss = {
      id: 3, x: 100, y: 100, sprite: 'test', tier: 'mini', hitFlashMs: 0,
      bossTelegraphs: [
        { ...area, id: 1, kind: 'line', angle: Math.PI / 2, width: 80 },
        { ...area, id: 2, kind: 'cone', angle: -Math.PI / 2, halfAngle: 0.32 },
      ],
    } as unknown as BattleMonsterState;
    try {
      scene.render({ ...emptyState, monsters: [boss] }, []);
      const line = scene['bossVisuals']['telegraphMeshes'].get('boss:1')!;
      const cone = scene['bossVisuals']['telegraphMeshes'].get('boss:2')!;
      expect(line.material.depthTest).toBe(false);
      expect(cone.material.depthTest).toBe(false);
      line.updateMatrixWorld(true);
      cone.updateMatrixWorld(true);
      const lineEnd = line.localToWorld(new Vector3(210, 0, 0));
      const coneEnd = cone.localToWorld(new Vector3(420, 0, 0));
      expect(lineEnd.x).toBeCloseTo(100);
      expect(lineEnd.z).toBeCloseTo(520);
      expect(coneEnd.x).toBeCloseTo(100);
      expect(coneEnd.z).toBeCloseTo(-320);

      scene.render({ ...emptyState, monsters: [{ ...boss, bossTelegraphs: boss.bossTelegraphs?.slice(1) }] }, []);
      expect(scene['bossVisuals']['telegraphMeshes'].has('boss:1')).toBe(false);
      expect(scene['bossVisuals']['telegraphMeshes'].get('boss:2')).toBe(cone);
    } finally {
      scene.dispose();
    }
  });

  it('怪物環形預警和命中特效都能跨越地形，並保留內環安全區', async () => {
    const scene = await createScene();
    const area = { kind: 'ring', x: 100, y: 100, radius: 320, innerRadius: 160 } as const;
    const boss = {
      id: 3, x: 100, y: 100, sprite: 'test', tier: 'mvp', hitFlashMs: 0,
      bossTelegraphs: [{ ...area, id: 1, fx: '', remainingMs: 50, totalMs: 2400 }],
      bossZones: [{ id: 2, x: 100, y: 100, radius: 220, style: 'vortex', remainingMs: 50, totalMs: 2400 }],
      bossTraces: [{ id: 3, style: 'thunder', areas: [area] }],
    } as unknown as BattleMonsterState;
    const ray = new Raycaster();
    /** 檢查世界座標是否位於幾何範圍內，包含環形中央的安全區。 */
    function projectsOnto(mesh: Mesh, x: number): boolean {
      mesh.updateMatrixWorld(true);
      ray.set(new Vector3(x, 50, area.y), new Vector3(0, -1, 0));
      return ray.intersectObject(mesh, false).length > 0;
    }

    try {
      scene.render({ ...emptyState, monsters: [boss] }, []);
      const warning = scene['bossVisuals']['telegraphMeshes'].get('boss:1')!;
      expect(projectsOnto(warning, 180)).toBe(false);
      expect(projectsOnto(warning, 340)).toBe(true);
      for (const key of ['boss-zone:2', 'boss-trace:3:0']) {
        const ground = scene['bossVisuals']['telegraphMeshes'].get(key)!;
        expect(ground.renderOrder).toBe(warning.renderOrder);
        expect(ground.material.depthTest).toBe(false);
      }

      scene.render(emptyState, [
        { type: 'boss_area_fx', style: 'wave', area, terrainOverlay: true },
        { type: 'boss_area_fx', style: 'wave', area },
      ]);
      expect(scene['bossVisuals']['telegraphMeshes'].has('boss:1')).toBe(false);
      const [impact, playerEffect] = scene['effectLayer']['effects'].keys();
      expect(projectsOnto(impact!, 180)).toBe(false);
      expect(projectsOnto(impact!, 340)).toBe(true);
      expect(impact!.renderOrder).toBe(warning.renderOrder);
      expect(impact!.material.depthTest).toBe(false);
      expect(impact!.material.depthWrite).toBe(false);
      expect(playerEffect!.material.depthTest).toBe(true);
      scene.render(emptyState, [], undefined, { deltaMs: 800, speed: 1 });
      expect(scene['effectLayer']['effects'].size).toBe(0);
    } finally {
      scene.dispose();
    }
  });

  it('只有怪物落點的 STR 地面效果使用預警的深度規則', async () => {
    const scene = await createScene();
    const event = { type: 'fx', x: 100, y: 100, radius: 80, fx: 'str_dust', strKey: 'str_dust' } as const;
    try {
      scene.render(emptyState, [{ ...event, terrainOverlay: true }, event]);
      const [monster, player] = scene['effectLayer']['effects'].keys();
      expect(monster!.material.depthTest).toBe(false);
      expect(monster!.renderOrder).toBeGreaterThan(player!.renderOrder);
      expect(player!.material.depthTest).toBe(true);
    } finally {
      scene.dispose();
    }
  });
});
