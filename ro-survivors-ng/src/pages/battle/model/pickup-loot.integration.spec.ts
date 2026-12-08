import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '@entities/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@entities/character';
import { DEFAULT_DIFFICULTY } from '@entities/difficulty';

import { createBattleSimulator } from './battle-simulator';
import type { BattleInitConfig } from './battle-state';

const CENTER = 4096;
const IDLE = { moveX: 0, moveY: 0 };

/** 以固定地圖與亂數建立拾取測試。 */
function start(rng = () => 0.99) {
  const config: BattleInitConfig = {
    character: createCharacter(
      { name: 'Loot', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
      { id: 'pickup-loot-test', createdAt: 1, characters: [] },
    ),
    stash: normalizeAccountStash({}), stageId: 'prontera', difficulty: DEFAULT_DIFFICULTY,
    mapBounds: { width: 8192, height: 8192, spawnX: CENTER, spawnY: CENTER },
    seed: 1, rng,
  };
  const sim = createBattleSimulator();
  sim.init(config);
  return { sim, config, snapshot: sim.toSnapshot(0) };
}

describe('經驗結晶與寶箱的戰鬥流程', () => {
  it('近身擊殺後先掉落結晶，吸附到玩家後才依原作公式增加戰鬥 EXP', () => {
    const { sim, config, snapshot } = start();
    const initial = sim.fromSnapshot({
      ...snapshot, expNext: 1000, combo: { count: 19, tier: 0, timerMs: 3000, best: 19 },
      bosses: [{ id: 'poring', x: CENTER, y: CENTER + 7, hp: 1, maxHp: 1 }],
    }, config);

    for (const dt of [50, 50, 49]) sim.step(dt, IDLE);
    const afterKill = sim.step(1, IDLE);
    expect(sim.drainEvents()).toContainEqual(expect.objectContaining({ type: 'monster_die', defId: 'poring' }));
    expect(afterKill.combo.count).toBe(20);
    expect(afterKill.player.exp).toBe(initial.player.exp);
    const gem = afterKill.pickups.find(({ kind }) => kind === 'gem');
    expect(gem).toMatchObject({ x: CENTER, value: Math.max(1, Math.round(1 * 1)), magnetizing: true });

    const flying = sim.step(8, IDLE);
    expect(flying.player.exp).toBe(initial.player.exp);
    expect(flying.pickups.find(({ id }) => id === gem?.id)?.y).toBeLessThan(gem!.y);

    const collected = sim.step(30, IDLE);
    expect(collected.pickups.some(({ id }) => id === gem?.id)).toBe(false);
    expect(collected.player.exp - initial.player.exp).toBe(gem!.value * initial.player.stats.expMult);
    expect(sim.step(30, IDLE).player.exp).toBe(collected.player.exp);
  });

  it('同批吸附三種經驗結晶時，每顆只在入袋時送出低音量音效', () => {
    const { sim, config, snapshot } = start();
    sim.fromSnapshot({
      ...snapshot, expNext: 1000,
      pickups: ['gem_blue', 'gem_yellow', 'gem_red'].map((kind, index) => ({
        kind, x: CENTER, y: CENTER - 20, value: index + 1,
      })),
    }, config);
    const state = sim.step(25, IDLE);
    expect(state.pickups).toHaveLength(0);
    const events = sim.drainEvents();
    expect(events.filter((event) => event.type === 'pickup' && event.kind === 'gem')).toHaveLength(3);
    expect(events.filter((event) => event.type === 'sfx' && event.sound === 'ef_coin2')).toEqual(
      Array.from({ length: 3 }, () => ({ type: 'sfx', sound: 'ef_coin2', volume: 0.2, limit: 2, minIntervalMs: 40 })),
    );
    expect(state.player.exp).toBe(6 * state.player.stats.expMult);
  });

  it('從原作快照還原三種經驗結晶與木寶箱，站在吸附範圍外時保留在地上', () => {
    const { sim, config, snapshot } = start();
    const kinds = ['gem_blue', 'gem_yellow', 'gem_red', 'chest'];
    sim.fromSnapshot({
      ...snapshot,
      pickups: kinds.map((kind, index) => ({ kind, x: CENTER + 170, y: CENTER + index * 12, value: index + 1 })),
    }, config);
    const state = sim.step(50, IDLE);
    expect(state.pickups.map(({ kind, x }) => ({ kind, x }))).toEqual([
      { kind: 'gem', x: CENTER + 170 }, { kind: 'gem', x: CENTER + 170 },
      { kind: 'gem', x: CENTER + 170 }, { kind: 'chest', x: CENTER + 170 },
    ]);
    expect(state.player.exp).toBe(0);
    expect(sim.toSnapshot(0).pickups.map(({ kind }) => kind)).toEqual(kinds);
  });

  it('玩家進入拾取範圍且 Zeny 足夠時，寶箱才飛向玩家並開啟', () => {
    const { sim, config, snapshot } = start();
    const pickups = [{ kind: 'chest', x: CENTER + 100, y: CENTER - 20, value: 0 }];
    sim.fromSnapshot({ ...snapshot, pickups }, config);
    expect(sim.step(50, IDLE).pickups[0]).toMatchObject({ x: CENTER + 100, magnetizing: false });
    const funded = sim.fromSnapshot({ ...snapshot, pickups, zeny: 500 }, config);
    const flying = sim.step(50, IDLE);
    expect(flying.pickups[0]).toMatchObject({ x: CENTER + 45, magnetizing: true });
    expect(flying.loot.zeny).toBe(funded.loot.zeny);
    sim.step(50, IDLE);
    const opened = sim.step(50, IDLE);
    expect(opened.pickups).toEqual([]);
    expect(opened.loot.chestsOpened).toBe(1);
    expect(opened.loot.zeny).toBeLessThan(funded.loot.zeny);
  });
});
