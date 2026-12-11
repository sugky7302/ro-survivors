import { describe, expect, it } from 'vitest';
import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import { DEFAULT_MAP_BOUNDS } from './battle-constants';
import { resolveStageScript } from './spawning/wave-spawner';
import { createWaveSpawnerState, tickWaveSpawner, type RuntimeMonster } from './spawning/wave-spawner';

function seededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function tickTo(timeSec: number, opts: Partial<Parameters<typeof tickWaveSpawner>[1]> = {}) {
  const state = createWaveSpawnerState(resolveStageScript('prontera'), DEFAULT_DIFFICULTY);
  const monsters: RuntimeMonster[] = [];
  const announces: Array<{ defId: string; tier: string }> = [];
  let enrage = 0;
  let meteorAnnounce = false;
  let nextId = 1;
  const rng = seededRng(7);
  // 以 150 秒一步推進到目標時間，讓每個 Mini 依序登場。
  for (let t = 150; t <= timeSec; t += 150) {
    const host: Parameters<typeof tickWaveSpawner>[1] = {
      elapsedSec: t,
      dtSec: 0.05,
      playerX: 1200,
      playerY: 1200,
      bounds: DEFAULT_MAP_BOUNDS,
      difficulty: DEFAULT_DIFFICULTY,
      isStory: false,
      monsters,
      rng,
      nextMonsterId: () => nextId++,
      addMonster: (m) => { monsters.push(m); },
      onBossAnnounce: (defId, tier) => { announces.push({ defId, tier }); },
      onBossEnrage: () => { enrage += 1; },
      onHordeAnnounce: () => {},
      onMeteorHurtPlayer: () => {},
      onMeteorImpact: () => {},
      onAnnounce: (key) => { if (key?.includes('meteorito') || key?.includes('tiempo')) meteorAnnounce = true; },
      emitFx: () => {},
      emitSfx: () => {},
      ...opts,
    };
    tickWaveSpawner(state, host);
  }
  return { state, monsters, announces, enrage, meteorAnnounce };
}

describe('頭目登場通告與逾時狂暴', () => {
  it('Mini 與 MVP 登場時各發出通告，MVP 的通告標記為 mvp', () => {
    const { announces, monsters } = tickTo(900);
    expect(announces.some((a) => a.tier === 'mini')).toBe(true);
    const mvp = announces.filter((a) => a.tier === 'mvp');
    expect(mvp).toHaveLength(1);
    expect(monsters.some((m) => m.defId === mvp[0].defId)).toBe(true);
  });

  it('時間到未擊敗則狂暴（mvpEnraged + 流星雨通告）', () => {
    const { state, meteorAnnounce } = tickTo(900);
    expect(state.mvpEnraged).toBe(true);
    expect(meteorAnnounce).toBe(true);
  });
});

it.each([30, 60])('以 %i Hz 逐步推進，流星的特效與命中仍依實際毫秒觸發', (rate) => {
  const script = resolveStageScript('prontera');
  const state = createWaveSpawnerState(script, DEFAULT_DIFFICULTY);
  state.pendingMeteors.push({
    x: 1200, y: 1200, radius: 100, elapsedMs: 0, overSecAtSpawn: 0, fxEmitted: false,
  });
  let fxAt = 0;
  let hitsAt = 0;
  const host: Parameters<typeof tickWaveSpawner>[1] = {
    elapsedSec: 0, dtSec: 1 / rate, playerX: 1200, playerY: 1200, bounds: DEFAULT_MAP_BOUNDS,
    difficulty: DEFAULT_DIFFICULTY, isStory: true, monsters: [], rng: () => 0.5,
    nextMonsterId: () => 1, addMonster: () => {},
    onBossAnnounce: () => {}, onBossEnrage: () => {}, onHordeAnnounce: () => {}, onMeteorHurtPlayer: () => {},
    emitFx: () => { fxAt = host.elapsedSec; },
    onMeteorImpact: () => { hitsAt = host.elapsedSec; },
  };
  for (let tick = 1; tick <= rate * 2; tick++) {
    tickWaveSpawner(state, { ...host, elapsedSec: tick / rate,
      emitFx: () => { fxAt = tick / rate; }, onMeteorImpact: () => { hitsAt = tick / rate; },
    });
  }
  expect(fxAt).toBeCloseTo(0.5);
  expect(hitsAt).toBeCloseTo(Math.ceil(1.15 * rate) / rate);
});
