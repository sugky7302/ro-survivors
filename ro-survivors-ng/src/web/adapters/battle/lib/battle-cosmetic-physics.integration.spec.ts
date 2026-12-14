import { afterEach, describe, expect, it, vi } from 'vitest';
import { testDamageNumberOptions } from './battle-scene-test-numbers';
import { normalizeAccountStash } from '@game/inventory';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@game/characters';
import { DEFAULT_DIFFICULTY, createBattleSimulator } from '@game/stages';
import type { AssetManifest } from '@web/adapters/assets';
import { BattleCosmeticPhysics } from '@renderer';
import { BattleScene } from './battle-visuals';
import type { WebGLRenderer } from '@renderer/testing';

const manifest = { maps: {}, sprites: {}, icons: {}, items: {}, fxTextures: {} } as AssetManifest;

/** 在同一套戰鬥輸入下比較物理呈現開關與模擬輸出。 */
async function runBattle(reducedMotion: boolean) {
  vi.stubGlobal('matchMedia', () => ({ matches: reducedMotion }));
  vi.stubGlobal('fetch', async () => new Response(null, { status: 404 }));
  const renderer = { setPixelRatio: vi.fn(), setClearColor: vi.fn(), render: vi.fn(), dispose: vi.fn() } as unknown as WebGLRenderer;
  const scene = new BattleScene(document.createElement('canvas'), manifest, 'prontera', testDamageNumberOptions, undefined, {
    createRenderer: () => renderer,
  });
  await scene.ready.catch(() => undefined);
  const physics = await BattleCosmeticPhysics.create(() => 0);
  scene['pickups']['cosmeticPhysics'] = physics;
  scene['pickups']['cosmeticPhysicsLoading'] = true;
  const simulator = createBattleSimulator();
  const character = createCharacter({
    name: 'PhysicsTester', job: 'mage', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
  }, { id: 'physics-test', createdAt: 1, characters: [] });
  const initial = simulator.init({
    character, stash: normalizeAccountStash({}), stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY, seed: 175, rng: () => 0.25,
    isStory: true, testInitialSkills: ['firebolt'],
  });
  const { x, y } = initial.player;
  simulator.spawnTestMonster({
    defId: 'poring', x: x + 170, y: y + 20, hp: 1, statuses: { stunMs: 20000 },
  });

  const snapshots = [];
  let peak = 0;
  try {
    for (let index = 0; index < 300; index++) {
      const state = simulator.step(1000 / 60, { moveX: 0, moveY: 0 });
      const events = simulator.drainEvents();
      scene.render(state, events, undefined, { deltaMs: 1000 / 60, speed: 1 });
      peak = Math.max(physics.bodyCount, peak);
      snapshots.push({ state: simulator.getState(), events });
    }
  } finally {
    scene.dispose();
  }
  return { snapshots, peak };
}

describe('物理呈現與戰鬥模擬隔離', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('開啟物理效果與減少動態效果時，完整模擬狀態、掉落位置和事件順序相同', async () => {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const enabled = await runBattle(false);
    const reduced = await runBattle(true);
    expect(enabled.snapshots.some(({ state }) => state.pickups.length > 0)).toBe(true);
    expect(enabled.snapshots.some(({ events }) => events.some((event) => event.type === 'monster_die'))).toBe(true);
    expect(enabled.peak).toBeGreaterThan(0);
    expect(reduced.peak).toBe(0);
    expect(enabled.snapshots).toEqual(reduced.snapshots);
  });
});
