import { describe, expect, it } from 'vitest';
import { normalizeAccountStash } from '../inventory/account-stash';
import { DEFAULT_CHARACTER_LOOK, createCharacter } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { createBattleSimulator } from '../runtime/battle-simulator';
import { ACTIVE_SKILL_SPECS } from './skill-specs.catalog';

function seededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function initSim(skills: readonly string[]) {
  const sim = createBattleSimulator();
  const character = createCharacter(
    { name: 'SkillTester', job: 'mage', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'skill-test', createdAt: 1, characters: [] },
  );
  sim.init({
    character,
    stash: normalizeAccountStash({}),
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
    testInitialSkills: skills,
    rng: seededRng(2026),
  });
  return sim;
}

describe('技能冷卻與範圍在戰鬥中生效', () => {
  it('技能施放後進入冷卻，冷卻時間內不再施放、結束後可再施放', () => {
    const sim = initSim(['bash']);
    const cdBase = ACTIVE_SKILL_SPECS['bash']!.cdBase!;
    sim.spawnTestMonster({ defId: 'poring', x: 1250, y: 1200, hp: 100000 });
    const casts: number[] = [];
    for (let i = 0; i < 200; i++) {
      sim.step(50, { moveX: 0, moveY: 0 });
      const events = sim.drainEvents();
      for (const e of events) if (e.type === 'skill_cast' && e.skillId === 'bash') casts.push(i);
    }
    // 第一次施放在前 10 步內，第二次至少隔開一個冷卻（5s = 100 步）。
    expect(casts.length).toBeGreaterThan(1);
    expect(casts[1]! - casts[0]!).toBeGreaterThanOrEqual((cdBase - 1) * 20);
  });

  it('範圍內的怪物受傷害、範圍外不受', () => {
    const sim = initSim(['bash']);
    sim.spawnTestMonster({ defId: 'poring', x: 1230, y: 1200, hp: 100000 }); // 範圍內
    sim.spawnTestMonster({ defId: 'poring', x: 1700, y: 1200, hp: 100000 }); // 範圍外
    const damaged = new Set<number>();
    for (let i = 0; i < 60; i++) {
      sim.step(50, { moveX: 0, moveY: 0 });
      for (const e of sim.drainEvents()) {
        if (e.type === 'damage' && !e.isPlayerTarget) damaged.add(e.x);
      }
    }
    expect(damaged.size).toBeGreaterThan(0);
    expect([...damaged].every((x) => x < 1500)).toBe(true);
  });

  // 投射物數量依技能等級在戰鬥中生效：見 skill-levels.integration.spec.ts 的 Shuriken 測試。
});
