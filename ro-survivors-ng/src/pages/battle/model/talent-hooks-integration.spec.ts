import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '@entities/account-stash';
import { DEFAULT_CHARACTER_LOOK, createCharacter, initialStats } from '@entities/character';
import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import type { JobId } from '@entities/job';

import { createBattleSimulator } from './battle-simulator';
import type { BattleInitConfig } from './battle-state';

function seededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeConfig(job: JobId, talents: Record<string, number>, seed: number): BattleInitConfig {
  const base = createCharacter(
    { name: 'HookInteg', job, slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: `hook-integ-${job}-${seed}`, createdAt: 1, characters: [] },
  );
  return {
    character: {
      ...base,
      stats: { str: 20, agi: 20, vit: 20, int: 20, dex: 20, luk: 20 },
      equipped: {},
      talents,
    },
    stash: normalizeAccountStash({}),
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
    mapBounds: {
      width: 2400,
      height: 2400,
      spawnX: 1200,
      spawnY: 1200,
      isWalkable: (x, y) => x >= 100 && x <= 2300 && y >= 100 && y <= 2300,
    },
    rng: seededRng(seed),
  };
}

function runSteps(sim: ReturnType<typeof createBattleSimulator>, steps: number, dtMs = 50): void {
  for (let i = 0; i < steps; i++) {
    const s = sim.step(dtMs, { moveX: 0, moveY: 0 });
    if (s.phase === 'picker') sim.choosePickerOption(0);
  }
}

describe('天賦鉤子模擬器整合測試', () => {
  it('start 鉤子：fountain 天賦讓 heal 在滿血無敵人時仍施放', () => {
    const withTalent = createBattleSimulator();
    withTalent.init(makeConfig('acolyte', { 'acolyte.0.fountain': 1 }, 11));
    runSteps(withTalent, 300);

    const without = createBattleSimulator();
    without.init(makeConfig('acolyte', {}, 11));
    runSteps(without, 300);

    const castHeal = (events: ReturnType<ReturnType<typeof createBattleSimulator>['drainEvents']>): boolean =>
      events.some((e) => e.type === 'skill_cast' && e.skillId === 'heal');
    expect(castHeal(withTalent.drainEvents())).toBe(true);
    expect(castHeal(without.drainEvents())).toBe(false);
  });

  it('tick 鉤子：sentinel 天賦每 0.5 秒對鄰近敵人造成 ruwach 傷害', () => {
    const sim = createBattleSimulator();
    sim.init(makeConfig('acolyte', { 'acolyte.2.light_strike': 1 }, 22));
    runSteps(sim, 600);

    const damageLog = sim.getState().damageLog;
    const ruwach = damageLog.find((entry) => entry.skillId === 'ruwach');
    expect(ruwach).toBeTruthy();
    expect(ruwach!.totalDamage).toBeGreaterThan(0);
  });

  it('hit 鉤子：blessProc 天賦在普攻命中時機率加祝福 buff', () => {
    const baseCfg = makeConfig('acolyte', { 'acolyte.2.bless_proc': 3 }, 33);
    const cfg: BattleInitConfig = {
      ...baseCfg,
      character: { ...baseCfg.character, equipped: { weapon: 'book' } },
      stash: normalizeAccountStash({
        inventory: [
          { uid: 'book', itemId: 1550, quality: 0, refine: 0, tier: 1, ilvl: 1, affixes: [], cards: [null] },
        ],
      }),
    };
    const sim = createBattleSimulator();
    sim.init(cfg);
    let sawBlessing = false;
    for (let i = 0; i < 1500; i++) {
      const s = sim.step(50, { moveX: 0, moveY: 0 });
      if (s.phase === 'picker') sim.choosePickerOption(0);
      if (s.player.buffs.some((b) => b.id === 'blessing')) sawBlessing = true;
    }
    expect(sawBlessing).toBe(true);
  });
});
