import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '../inventory/account-stash';
import { DEFAULT_CHARACTER_LOOK, createCharacter } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import type { JobId } from '../jobs/job.constants';

import { createBattleSimulator } from '../runtime/battle-simulator';
import type { BattleInitConfig } from '../runtime/battle-init';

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
    testInitialTalentEffects: talents,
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
    const without = createBattleSimulator();
    without.init(makeConfig('acolyte', {}, 11));
    expect(withTalent.getState().player.skills.some(skill => skill.id === 'heal')).toBe(false);
    withTalent.applyCheat({ kind: 'skill', id: 'heal', level: 1 });
    // 兩組都有 Heal。只步進至開局第一次冷卻結束，排除掉落、升級及附近敵人。
    without.applyCheat({ kind: 'skill', id: 'heal', level: 1 });
    for (const sim of [withTalent, without]) {
      const initial = sim.getState();
      expect(initial.player.skills.some(({ id }) => id === 'heal')).toBe(true);
      expect(initial.player.hp).toBe(initial.player.maxHp);
      runSteps(sim, 8);
      const state = sim.getState();
      expect(state.player.level).toBe(1);
      expect(state.player.hp).toBe(state.player.maxHp);
      expect(state.monsters).toHaveLength(0);
    }

    const castHeal = (events: ReturnType<ReturnType<typeof createBattleSimulator>['drainEvents']>): boolean =>
      events.some((e) => e.type === 'skill_cast' && e.skillId === 'heal');
    expect(castHeal(withTalent.drainEvents())).toBe(true);
    expect(castHeal(without.drainEvents())).toBe(false);
  });

  it('tick 鉤子：sentinel 天賦每 0.5 秒對鄰近敵人造成 ruwach 傷害', () => {
    const sim = createBattleSimulator();
    const { player } = sim.init(makeConfig('acolyte', { 'acolyte.2.light_strike': 1 }, 22));
    const stepMs = 1000 / 32;
    const hitRadius = 85 * player.stats.areaMult;
    // 受控敵人放在前兩次光球命中的位置。保留相同的戰鬥步進，排除波次與選卡時序。
    for (const timeSec of [1 / 32, 17 / 32]) {
      const angle = 2.6 * timeSec;
      sim.spawnTestMonster({
        defId: 'poring', hp: 1000, statuses: { stunMs: 2000 },
        x: player.x + Math.cos(angle) * hitRadius, y: player.y + Math.sin(angle) * hitRadius,
      });
    }
    const hits: number[] = [];
    for (let tick = 0; tick < 17; tick++) {
      sim.step(stepMs, { moveX: 0, moveY: 0 });
      if (sim.drainEvents().some((event) => event.type === 'damage' && event.skillId === 'ruwach')) hits.push(tick);
    }
    expect(hits).toEqual([0, 16]);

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
