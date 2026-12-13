import { WeaponType } from '../items/item-identifiers';
import { describe, expect, it } from 'vitest';
import { normalizeAccountStash } from '../inventory/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK, normalizeCharacter } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { getFirstJobs, getSecondJobs, getStartSkill } from '../jobs/jobs.rules';
import type { JobId } from '../jobs/job.constants';
import { decodeRunSnapshot, encodeRunSnapshot } from '../saves/run-session/snapshot-codec';
import { ACTIVE_SKILL_SPECS } from '../skills/skill-specs.catalog';
import { getJobSkillPool } from '../skills/job-skill-pool.catalog';
import { createBattleSimulator } from '../runtime/battle-simulator';
import type { BattleInitConfig } from '../runtime/battle-init';
import { rollLevelUpChoices, type LevelPickerRollContext } from './picker-system';

const promotions = getFirstJobs().flatMap(({ id }) =>
  getSecondJobs(id).map((job) => ({ base: id, promoted: job.id })),
);

/** 用空技能槽及固定亂數重現第一手選卡。只提供起始技能要求的武器。 */
function emptyHand(jobId: JobId, promotionId?: JobId): LevelPickerRollContext {
  const starter = getStartSkill(jobId);
  return {
    jobId, promotionId, maxSkills: 6, learnedTalentSkills: [],
    weaponType: ACTIVE_SKILL_SPECS[starter ?? '']?.weapons?.[0] ?? WeaponType.Sword,
    hasShield: false, slots: [], activeSkills: [], passiveRanks: {}, discovery: 0, easyMode: false,
    banishedIds: new Set(), focusedIds: new Set(), rng: () => 0.01,
  };
}

describe('轉職後的升級選卡', () => {
  it('覆蓋目前所有 14 個二轉職業', () => {
    expect(promotions).toHaveLength(14);
  });

  it.each(promotions)('$base → $promoted 在兩種儲存格式下抽到相同的一轉候選', ({ base, promoted }) => {
    const legacy = rollLevelUpChoices(emptyHand(base, promoted));
    const standard = rollLevelUpChoices(emptyHand(promoted, promoted));
    expect(standard).toEqual(legacy);
    expect(standard).toHaveLength(3);
    expect(standard[0]?.targetId).toBe(getStartSkill(base));
    expect(standard.every(({ targetId }) => getJobSkillPool(base).includes(targetId))).toBe(true);
    expect(rollLevelUpChoices(emptyHand(promoted))).toEqual(standard);
  });

  it.each(['taekwon', 'ninja', 'gunslinger'] as const)('%s 的初始候選仍限於該職業技能池', (job) => {
    const hand = rollLevelUpChoices(emptyHand(job));
    expect(hand).toHaveLength(3);
    expect(hand[0]?.targetId).toBe(getStartSkill(job));
    expect(hand.every(({ targetId }) => getJobSkillPool(job).includes(targetId))).toBe(true);
  });

  it('騎士由一轉技能池開始抽，排除已禁用技能後同時納入已解鎖的二轉天賦技能', () => {
    const context = emptyHand('knight', 'knight');
    expect(rollLevelUpChoices(context).map(({ id }) => id))
      .toEqual(['new:bash', 'new:magnum', 'new:sword_dance']);
    const banishedIds = new Set(getJobSkillPool('swordsman').filter((id) => id !== 'bash'));
    expect(rollLevelUpChoices({ ...context, banishedIds }).map(({ id }) => id))
      .toEqual(['new:bash']);
    expect(rollLevelUpChoices({
      ...context, banishedIds, learnedTalentSkills: ['bash', 'brandish_spear', 'brandish_spear'],
    }).map(({ id }) => id)).toEqual(['new:bash', 'new:brandish_spear']);
    expect(rollLevelUpChoices({ ...context, skillPoolRules: false }).map(({ id }) => id))
      .toEqual(['heal:potion']);
  });

  it('續玩保留已選技能、待選手牌及掉落卡片，後續選卡使用保存的規則', () => {
    const base = createCharacter(
      { name: 'KnightQA', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
      { id: 'picker-job-lineage', createdAt: 1, characters: [] },
    );
    const character = normalizeCharacter({
      ...base, jobLevel: 50, promotion: 'knight', equipped: { weapon: 'qa-sword' },
    });
    expect(character).toMatchObject({ job: 'knight', promotion: 'knight' });
    const config: BattleInitConfig = {
      character, stageId: 'prontera', difficulty: DEFAULT_DIFFICULTY, rng: () => 0.01,
      stash: normalizeAccountStash({ inventory: [{ uid: 'qa-sword', itemId: 1104, cards: [] }] }),
    };
    const sim = createBattleSimulator();
    sim.init(config);
    sim.applyCheat({ kind: 'levelup' });
    expect(sim.getState().pendingPicker?.choices[0]?.targetId).toBe('bash');
    sim.choosePickerOption(0);
    sim.applyCheat({ kind: 'card', amount: 4001 });
    sim.applyCheat({ kind: 'levelup' });
    const beforeResume = sim.getState();
    const snapshot = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(1)))!;
    expect(snapshot.skillPoolRules).toBe(1);
    expect(snapshot.runCards).toEqual([4001]);

    for (const skillPoolRules of [1, undefined] as const) {
      const recorded = { ...snapshot, skillPoolRules };
      const resumed = sim.fromSnapshot(recorded, config);
      expect(resumed.player.skills.map(({ id, level }) => ({ id, level })))
        .toEqual(beforeResume.player.skills.map(({ id, level }) => ({ id, level })));
      expect(resumed.pendingPicker?.choices).toEqual(beforeResume.pendingPicker?.choices);
      const savedAgain = sim.toSnapshot(2);
      expect(savedAgain.skillPoolRules).toBe(skillPoolRules);
      expect(savedAgain.runCards).toEqual([4001]);

      const next = sim.fromSnapshot({ ...recorded, hand: undefined }, config);
      expect(next.pendingPicker?.choices.some(({ id }) => id === 'new:magnum')).toBe(skillPoolRules === 1);
    }
  });
});
