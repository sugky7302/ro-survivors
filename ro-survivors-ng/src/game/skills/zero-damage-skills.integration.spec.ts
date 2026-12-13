import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '../inventory/account-stash';
import { DEFAULT_CHARACTER_LOOK, createCharacter } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { ACTIVE_SKILL_SPECS } from './skill-specs.catalog';

import { ZERO_DAMAGE_SKILL_IDS } from '../combat/battle-constants';

import { createBattleSimulator } from '../runtime/battle-simulator';
import { createMulberry32 } from '@engine';
import type { BattleEvent } from '../events/battle-event';
import type { BattleInitConfig } from '../runtime/battle-init';

const CENTER = 1200;
const STEP_MS = 20;

/** 建立指定技能、固定亂數的單機戰鬥（劇情關卡，只有測試怪物）。 */
function battle(skill: string, rank = 0) {
  const character = createCharacter(
    { name: 'Tester', job: 'mage', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'zero-damage', createdAt: 1, characters: [] },
  );
  const config: BattleInitConfig = {
    character,
    stash: normalizeAccountStash({}),
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
    isStory: true,
    mapBounds: { width: 2400, height: 2400, spawnX: CENTER, spawnY: CENTER, isWalkable: () => true },
    testInitialSkills: [skill],
    rng: createMulberry32(4242),
  };
  const sim = createBattleSimulator();
  sim.init(config);
  if (rank > 0) {
    sim.fromSnapshot({
      ...sim.toSnapshot(1),
      runItems: [['skill', { item: skill, vals: Array.from({ length: rank }, () => 1), quality: 1 }]],
    }, config);
  }
  return { sim, config };
}

/** 推進模擬時間並擷取這段時間的事件。 */
function advance(sim: ReturnType<typeof battle>['sim'], durationMs: number): BattleEvent[] {
  const events: BattleEvent[] = [];
  for (let elapsed = 0; elapsed < durationMs; elapsed += STEP_MS) {
    sim.step(STEP_MS, { moveX: 0, moveY: 0 });
    events.push(...sim.drainEvents());
  }
  return events;
}

describe('原作 0 傷害技能（冰凍術）', () => {
  it('冰凍術命中不造成傷害，只套用凍結', () => {
    const { sim } = battle('frost_diver');
    sim.spawnTestMonster({ defId: 'poring', x: CENTER + 90, y: CENTER, hp: 1_000_000 });
    const events = advance(sim, 4000);

    expect(events.some((event) => event.type === 'skill_cast' && event.skillId === 'frost_diver')).toBe(true);
    // 沒有任何冰凍術的傷害事件，也沒有記到傷害統計。
    expect(events.filter((event) => event.type === 'damage' && event.skillId === 'frost_diver')).toHaveLength(0);
    expect(sim.getState().damageLog.some((entry) => entry.skillId === 'frost_diver')).toBe(false);
    // 目標確實被凍結。
    expect(sim.getState().monsters[0]?.statuses.freezeMs).toBeGreaterThan(0);
  });

  it('神祇的追加冰箭傷害記在冰箭術名下', () => {
    const { sim } = battle('frost_diver', 1);
    sim.spawnTestMonster({ defId: 'poring', x: CENTER + 90, y: CENTER, hp: 1_000_000 });
    const events = advance(sim, 5000);

    const frostHits = events.filter((event) => event.type === 'damage' && event.skillId === 'frost_diver');
    const coldHits = events.filter((event) => event.type === 'damage' && event.skillId === 'coldbolt');
    expect(frostHits).toHaveLength(0);
    expect(sim.getState().player.skills.some(({ id }) => id === 'coldbolt')).toBe(false);
    expect(coldHits.length).toBeGreaterThan(0);
    expect(sim.getState().damageLog.filter((entry) => entry.skillId === 'frost_diver')).toHaveLength(0);
    expect(sim.getState().damageLog.some((entry) => entry.skillId === 'coldbolt')).toBe(true);
  });

  it('舊版旗標保留 14 點退回傷害，新局快照寫入 zeroDamageSkillRules', () => {
    const { sim: legacy, config } = battle('frost_diver');
    legacy.fromSnapshot({ ...legacy.toSnapshot(1), zeroDamageSkillRules: undefined }, config);
    legacy.spawnTestMonster({ defId: 'poring', x: CENTER + 90, y: CENTER, hp: 1_000_000 });
    const legacyEvents = advance(legacy, 4000);
    expect(legacyEvents.some((event) => event.type === 'damage' && event.skillId === 'frost_diver')).toBe(true);

    const { sim } = battle('frost_diver');
    expect(sim.toSnapshot().zeroDamageSkillRules).toBe(1);
  });

  it('dmgBase 0 的技能只有二轉等具備 dmg 面者保留傷害', () => {
    const zero = Object.values(ACTIVE_SKILL_SPECS)
      .filter((spec) => spec.dmgBase === 0 && !spec.aspects.includes('dmg'))
      .map((spec) => spec.id);
    // 原作 dmg 0、沒有傷害面的技能必須列在這份清單（本批只鎖定其中會經標準管線者）。
    expect(zero).toContain('frost_diver');
    expect(zero).toContain('provoke');
    expect(zero).not.toContain('back_stab');
    expect(zero.filter((id) => id === 'back_stab' || id === 'blitz_beat' || id === 'cart_rush')).toHaveLength(0);
  });
});

/** 統計指定技能在 6 秒內造成的直接傷害事件次數。 */
function directDamageCount(skill: string): number {
  const { sim } = battle(skill);
  sim.spawnTestMonster({ defId: 'poring', x: CENTER + 60, y: CENTER, hp: 1_000_000 });
  sim.spawnTestMonster({ defId: 'poring', x: CENTER + 100, y: CENTER, hp: 1_000_000 });
  return advance(sim, 6000).filter((event) => event.type === 'damage' && event.skillId === skill && event.status === undefined).length;
}

describe('原作 0 傷害技能盤點', () => {
  it('清單中的控制、治療與輔助區域技能不會造成本體傷害', () => {
    const offenders = [...ZERO_DAMAGE_SKILL_IDS].filter((id) => directDamageCount(id) > 0);
    expect(ZERO_DAMAGE_SKILL_IDS.size).toBe(17);
    expect(offenders).toEqual([]);
  }, 120_000);

  it('原作有傷害、資料省略 dmgBase 的二轉技能仍保留傷害', () => {
    for (const id of ['back_stab', 'cart_rush', 'blitz_beat', 'new_moon_kick']) {
      expect(directDamageCount(id)).toBeGreaterThan(0);
    }
  }, 120_000);
});
