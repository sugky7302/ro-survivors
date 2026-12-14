import { createRuntimeSkillSlot } from '../skills/skill-executor';
import { normalizeAchievements } from '../achievements/achievement.rules';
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

it('出征只攜帶普攻，核心保障首次選卡，放逐資格與鎖定清單隨局保存', () => {
  const character = createCharacter(
    { name: 'MageQA', job: 'mage', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'mage-pool', createdAt: 1, characters: [] },
  );
  const config: BattleInitConfig = {
    character: { ...character, expedition: { core: 'coldbolt', banished: ['firebolt'] } },
    stageId: 'prontera', difficulty: DEFAULT_DIFFICULTY, stash: normalizeAccountStash(), rng: () => 0,
  };
  const sim = createBattleSimulator();
  sim.init(config);
  expect(sim.toSnapshot(1).expeditionPlan?.banished).toEqual([]);
  sim.init({ ...config, achievementProgress: normalizeAchievements({ perks: { banish: 1 } }) });
  expect(sim.getState().player.skills).toHaveLength(1);
  const saved = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(2)))!;
  expect(saved.expeditionPlan?.banished).toEqual(['firebolt']);
  sim.fromSnapshot(saved, { ...config, character });
  sim.applyCheat({ kind: 'levelup' });
  const hand = sim.getState().pendingPicker!.choices.map(choice => choice.targetId);
  expect(hand[0]).toBe('coldbolt');
  expect(hand).not.toContain('firebolt');
  expect(sim.toSnapshot(3).expeditionPlan).toEqual(saved.expeditionPlan);
});

describe('出征分層選卡', () => {
  const ids = ['firebolt', 'coldbolt', 'lightning_bolt', 'fire_wall', 'soul_strike', 'frost_diver', 'sight'];
  /** 固定一組不受裝備影響的學習池，並把普攻放在主動技能以外。 */
  function deal(count: number, random: number, pool = ids, maxSkills = 4) {
    const activeSkills = [createRuntimeSkillSlot('atk_rod', true),
      ...ids.slice(0, count).map(id => createRuntimeSkillSlot(id, false))];
    return rollLevelUpChoices({
      ...emptyHand('mage'), maxSkills, activeSkills, slots: ids.slice(0, count), rng: () => random,
      firstLevel: count === 0,
      expedition: {
        core: pool.includes('coldbolt') ? 'coldbolt' : null, limit: 0, banished: [],
        pool: pool.map(id => ({ id, name: id, level: 0, rune: false, weight: 100 })),
      },
    });
  }

  it.each([0, 0.99])('首輪與重抽都列三個不同新招，核心在首位 %s', random => {
    const cards = deal(0, random);
    expect(cards[0].targetId).toBe('coldbolt');
    expect(new Set(cards.map(c => c.targetId)).size).toBe(3);
    expect(cards.every(c => c.kind === 'new_skill')).toBe(true);
  });

  it.each([1, 2, 3])('已學 %i 招時各保留一格，第三格各半', count => {
    for (const random of [0.49, 0.5]) {
      const cards = deal(count, random);
      expect(cards.map(c => c.kind)).toEqual(['new_skill', 'upgrade_skill', random < 0.5 ? 'new_skill' : 'upgrade_skill']);
      expect(new Set(cards.map(c => c.targetId)).size).toBe(3);
    }
  });

  it.each([4, 5, 6])('普攻不占 %i 格，最後一格填滿才停止提供學習卡', limit => {
    expect(deal(limit - 1, 0, ids, limit).some(card => card.kind === 'new_skill')).toBe(true);
    expect(deal(limit, 0, ids, limit).map(card => card.kind)).toEqual(Array(3).fill('upgrade_skill'));
  });

  it('滿四招只升級，極小池先出新招再補普攻', () => {
    expect(deal(4, 0).map(c => c.kind)).toEqual(Array(3).fill('upgrade_skill'));
    expect(deal(0, 0, ['coldbolt']).map(c => c.targetId)).toEqual(['coldbolt', 'atk_rod']);
    expect(deal(0, 0, []).map(c => c.targetId)).toEqual(['atk_rod']);
  });
});
