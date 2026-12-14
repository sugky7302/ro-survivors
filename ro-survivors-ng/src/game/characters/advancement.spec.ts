import { describe, expect, it } from 'vitest';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats, normalizeCharacter } from './index';
import { AdvancedJob, activeAdvancement, advancementFor, rescueComplete } from './advancement';
import { computeBattleStats } from './stats/compute-battle-stats';
import { jobLevelLimit } from './character-growth.rules';
import { applyLoadoutPreset, captureLoadoutPreset } from '../equipment/loadouts/preset.rules';
import { normalizeAccountStash } from '../inventory/account-stash';
import { allocateTalent, characterTalents, getJobTalents, resetSpecialization } from '../talents';
import { ADVANCED_SKILLS } from '../skills/advanced-skills.catalog';
import { applySkillUpgrade, createRuntimeSkillSlot } from '../skills/skill-executor';
import { prepareExpedition } from '../modes/expedition/entry';
import { startExpedition } from '../modes/expedition/start';
import type { DefaultBattleSimulator } from '../runtime/battle-simulator';
import { DEFAULT_DIFFICULTY } from '../difficulty';
import { decodeRunSnapshot, encodeRunSnapshot } from '../saves/run-session';

const base = createCharacter({
  name: 'Hero', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
}, { id: 'hero', createdAt: 1, characters: [] });
const knight = { ...base, job: 'knight' as const, promotion: 'knight' as const, jobLevel: 50, spec: 0 };
const lord = { ...knight, glastRescued: true, advancedJob: AdvancedJob.LordKnight, secondarySpec: 1 };
const stash = normalizeAccountStash({});
const spiral = 'advanced_spiral.mastery';

describe('進階二轉', () => {
  it('13 條路線各有三個分支，每支兩招且不遮住原有天賦', () => {
    const jobs = new Set([...ADVANCED_SKILLS.values()].map(skill => skill.job));
    expect(jobs.size).toBe(12);
    const routes = new Set<AdvancedJob>();
    for (const job of jobs) {
      for (const gender of ['m', 'f']) {
        const profile = { job, look: { gender } };
        const advancedJob = advancementFor(profile)!;
        routes.add(advancedJob);
        const standard = getJobTalents(job);
        const nodes = characterTalents(job, { ...profile, advancedJob }).filter(node => node.learn && ADVANCED_SKILLS.has(node.learn));
        expect(nodes).toHaveLength(6);
        expect(new Set(nodes.map(node => [node.branch, node.row].join('.'))).size).toBe(6);
        expect(nodes.every(node => node.col > Math.max(...standard.map(other => other.col)))).toBe(true);
        expect(characterTalents(job, profile)).toEqual(standard);
      }
    }
    expect(routes).toEqual(new Set(Object.values(AdvancedJob)));
    expect(advancementFor({ job: 'bard', look: { gender: 'f' } })).toBe(AdvancedJob.Gypsy);
    expect(advancementFor({ ...lord, id: 'dev' })).toBeUndefined();
    expect(advancementFor({ job: 'star_gladiator' })).toBeUndefined();
  });

  it('舊進階角色保留 Job 70、經驗、專精、天賦與造型，救援旗標本身不能進階', () => {
    const saved = { ...lord, level: 85, jobLevel: 70, jobExp: 234, exp: 45, talents: { [spiral]: 2 } };
    for (const job of ['knight', 'swordsman'] as const) {
      const migrated = normalizeCharacter({ ...saved, job, levelRules: undefined });
      expect(migrated).toMatchObject(saved);
      expect(jobLevelLimit(migrated, 2)).toBe(100);
      expect(normalizeCharacter({ ...migrated, jobLevel: 101 }).jobLevel).toBe(100);
    }
    expect(rescueComplete({ ...knight, glastRescued: true })).toBe(false);
    expect(rescueComplete({ ...base, glastRescued: true })).toBe(true);
    expect(activeAdvancement({ ...lord, advancedJob: AdvancedJob.Paladin })).toBeUndefined();
    expect(normalizeCharacter({ ...lord, secondarySpec: 0 }).secondarySpec).toBeUndefined();
    expect(jobLevelLimit(knight, 2)).toBe(50);
  });

  it('進階保留基本等級與素質面板，錯誤路線不提供技能', () => {
    const config = { stash, runLevel: 1, passives: {}, runItems: {} };
    const normal = computeBattleStats({ ...config, character: knight });
    const advanced = computeBattleStats({ ...config, character: lord });
    const invalid = computeBattleStats({
      ...config, character: { ...lord, advancedJob: AdvancedJob.Paladin, talents: { [spiral]: 1 } },
    });
    expect(advanced.stats.maxHp).toBe(normal.stats.maxHp);
    expect(advanced.stats.atk).toBe(normal.stats.atk);
    expect(invalid.stats.maxHp).toBe(normal.stats.maxHp);
    expect(invalid.stats.atk).toBe(normal.stats.atk);
    expect(invalid.loadout.learnedSkills).not.toContain('advanced_spiral');
  });

  it('第二專精開放另一支，不能投資第三支，配裝方案還原兩個專精', () => {
    const result = allocateTalent(spiral, 'knight', 50, {}, 0, lord);
    expect(result.changed).toBe(true);
    expect(allocateTalent(spiral, 'knight', 50, {}, 0, knight).changed).toBe(false);
    expect(allocateTalent('advanced_parrying.mastery', 'knight', 50, {}, 0, lord).changed).toBe(false);
    const preset = captureLoadoutPreset({ ...lord, talents: result.talents }, stash);
    const cleared = { ...lord, spec: undefined, secondarySpec: undefined };
    expect(applyLoadoutPreset(cleared, stash, preset).character).toMatchObject({
      spec: 0, secondarySpec: 1, talents: result.talents,
    });
    expect(applyLoadoutPreset(knight, stash, preset).character.talents[spiral]).toBeUndefined();
  });

  it('洗點後新局移除解鎖，舊局還原已取得的技能和升級', () => {
    const character = { ...lord, talents: { [spiral]: 2 }, jobLevel: 70 };
    const config = { character, stash, stageId: 'glast_heim', difficulty: DEFAULT_DIFFICULTY,
      expandedContent: true, resuming: false, gearScore: 460 };
    const options = { seed: 734, debugEvents: true, walkGrid: null, isWalkable: () => true };
    const battle = startExpedition(prepareExpedition(config)!, options).simulator as DefaultBattleSimulator;
    expect(battle.charJobLimit).toBe(100);
    expect(battle.loadout.learnedSkills).toContain('advanced_spiral');
    expect(battle.stats.skillMods['advanced_spiral'].dmg).toBeCloseTo(0.16);
    const slot = createRuntimeSkillSlot('advanced_spiral', false);
    applySkillUpgrade(slot, { aspect: 'dmg', rarity: 0, amount: 0.1 });
    battle.skills.push(slot);
    const snapshot = decodeRunSnapshot(encodeRunSnapshot(battle.toSnapshot(1)))!;
    expect(snapshot.slots).toContain('advanced_spiral');
    const reset = resetSpecialization(character.talents, 'knight', 200, 0);
    expect(reset.ok).toBe(true);
    const cleared = { ...character, talents: reset.talents, spec: undefined, secondarySpec: undefined };
    const next = prepareExpedition({ ...config, character: cleared })!;
    const fresh = startExpedition(next, options).simulator as DefaultBattleSimulator;
    expect(fresh.loadout.learnedSkills).not.toContain('advanced_spiral');
    expect(fresh.skills.some(slot => slot.id === 'advanced_spiral')).toBe(false);
    const restored = startExpedition(next, options, snapshot).simulator as DefaultBattleSimulator;
    expect(restored.skills.find(slot => slot.id === 'advanced_spiral')?.level).toBe(2);
    expect(restored.charJobLimit).toBe(100);
  });
});
