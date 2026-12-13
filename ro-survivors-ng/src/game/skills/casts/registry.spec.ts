import { describe, expect, it, vi } from 'vitest';
import { normalizeAccountStash } from '../../inventory/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../../characters/character.rules';
import { initialStats } from '../../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../../difficulty/difficulty.catalog';
import { JobId } from '../../jobs/job.constants';
import { ACTIVE_SKILL_SPECS } from '../skill-specs.catalog';
import { getJobSkillPool } from '../job-skill-pool.catalog';
import { isSecondJobSkill } from '../second-job-skills.catalog';
import { DefaultBattleSimulator } from '../../runtime/battle-simulator';
import { createRuntimeSkillSlot, executeActiveSkill } from '../skill-executor';
import { lookupCast, lookupSecondJobCast } from './registry';

describe('擴充職業施放表', () => {
  it('涵蓋五職並保留受擊入口和 S2 的優先範圍', () => {
    const skills = [
      ...getJobSkillPool(JobId.Taekwon),
      ...getJobSkillPool(JobId.Ninja),
      ...getJobSkillPool(JobId.Gunslinger),
      'warmth_sun',
      'solar_burst',
      'full_moon_kick',
      'new_moon_kick',
      'falling_star',
      'union',
      'esma',
      'estin',
      'estun',
      'kaizel',
      'kaahi',
      'kaupe',
    ];
    expect(new Set(skills).size).toBe(28);
    for (const id of skills) {
      const handler = lookupCast(id);
      expect(id === 'counter_kick' ? handler?.onPlayerHit : handler?.cast, id).toBeTypeOf(
        'function',
      );
    }
    for (const id of Object.keys(ACTIVE_SKILL_SPECS)) {
      expect(Boolean(lookupSecondJobCast(id)), id).toBe(isSecondJobSkill(id));
    }
    expect(lookupCast('constructor')).toBeUndefined();
  });

  it('原子優先於專用處理器，只有 null 回退至標準投射物', () => {
    const sim = new DefaultBattleSimulator();
    sim.init({
      character: createCharacter(
        {
          name: '忍者',
          job: JobId.Ninja,
          slot: 0,
          look: DEFAULT_CHARACTER_LOOK,
          stats: initialStats(),
        },
        { id: 'registry', createdAt: 1, characters: [] },
      ),
      stash: normalizeAccountStash({}),
      stageId: 'prontera',
      difficulty: DEFAULT_DIFFICULTY,
      seed: 428,
      mapBounds: { width: 2400, height: 2400, spawnX: 1200, spawnY: 1200 },
    });
    sim.spawnTestMonster({ defId: 'poring', x: 1260, y: 1200, hp: 5000 });
    const host = sim.buildSkillHost(sim.getBuffSnapshot());
    const slot = createRuntimeSkillSlot('shuriken', false);
    const cast = vi.spyOn(lookupCast(slot.id)!, 'cast');
    try {
      expect(executeActiveSkill(slot, { ...host, skillAtomsRules: 2 })).toBe(true);
      expect(cast).not.toHaveBeenCalled();
      const legacy = { ...host, skillAtomsRules: 1 as const };
      expect(executeActiveSkill(slot, legacy)).toBe(true);
      expect(cast).toHaveReturnedWith(null);
      cast.mockReturnValueOnce(false);
      expect(executeActiveSkill(slot, legacy)).toBe(false);
      expect(executeActiveSkill(createRuntimeSkillSlot('counter_kick', false), host)).toBe(false);
    } finally {
      // 施放表由整個模組共用，測試失敗時也必須還原。
      cast.mockRestore();
    }
  });
});
