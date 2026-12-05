import { describe, expect, it } from 'vitest';

import {
  BASE_LEVEL_CAP, CHARACTER_JOB_REFERENCES, DEFAULT_CHARACTER_LOOK, baseExperienceToNext, characterJob, characterNameError,
  createCharacter, grantExperience, initialStats, isCharacterRosterV1, jobExperienceToNext,
  moveCharacter, normalizeCharacter, remainingStatPoints, removeCharacter, renameCharacter, rollStartingStats, settleCharacterRun,
  sortCharacters, statBudget, statUpgradeCost,
} from '../index';
import type { CharacterDraft } from '../index';

const draft: CharacterDraft = {
  name: ' 諾亞 ', job: 'swordsman', slot: 0,
  look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
};
const context = { id: 'char-1', createdAt: 20, characters: [] };

describe('角色規則', () => {
  it('保留所有職業與初始裝備，並檢查建立資格', () => {
    expect(CHARACTER_JOB_REFERENCES.filter(({ rank }) => rank === 1)).toHaveLength(9);
    expect(CHARACTER_JOB_REFERENCES.filter(({ rank }) => rank === 2)).toHaveLength(14);
    expect(characterJob('swordsman')?.starterItemIds).toEqual([1101, 2101, 2301]);
    expect(() => createCharacter({ ...draft, job: 'knight' }, context)).toThrow();
    expect(() => createCharacter({ ...draft, job: 'taekwon' }, context)).toThrow();
    expect(createCharacter({ ...draft, job: 'taekwon' }, { ...context, unlocks: ['taekwon'] }).job).toBe('taekwon');
  });

  it('檢查名稱、素質預算和 15 個欄位，並輸出可驗證的角色', () => {
    const character = createCharacter(draft, context);
    expect(character).toMatchObject({ id: 'char-1', name: '諾亞', level: 1, jobLevel: 1, levelRules: 5 });
    expect(isCharacterRosterV1([character])).toBe(true);
    expect(isCharacterRosterV1([character, { ...character, id: 'char-2' }])).toBe(false);
    expect(characterNameError('諾亞', [character])).toBe('duplicate-name');
    expect(characterNameError('🤔', [])).toBe('invalid-name');
    expect(characterNameError('go die', [])).toBe('blocked-name');
    expect(() => createCharacter({ ...draft, slot: 15 }, context)).toThrow();
    expect(() => createCharacter({ ...draft, stats: { ...draft.stats, str: 99 } }, context)).toThrow();
  });

  it('使用指定的亂數配點，每次只選擇可負擔的素質', () => {
    const draws = Array<number>(24).fill(0);
    const stats = rollStartingStats(draws);
    expect(stats).toEqual({ str: 20, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 });
    expect(remainingStatPoints(1, stats)).toBe(1);
    expect(() => rollStartingStats([1])).toThrow();
  });

  it('套用經驗曲線、素質費用與上限', () => {
    expect(baseExperienceToNext(10)).toBe(5901);
    expect(jobExperienceToNext(1)).toBe(10);
    expect(jobExperienceToNext(10)).toBe(321);
    expect(statBudget(1)).toBe(48);
    expect(statBudget(6)).toBe(64);
    expect(statUpgradeCost(10)).toBe(2);
    expect(statUpgradeCost(11)).toBe(3);
    expect(remainingStatPoints(1, { ...draft.stats, str: 12 })).toBe(25);
    const gain = baseExperienceToNext(1) + baseExperienceToNext(2) + 7;
    expect(grantExperience({ level: 1, exp: 0 }, gain, BASE_LEVEL_CAP, baseExperienceToNext)).toEqual({ level: 3, exp: 7 });
    expect(baseExperienceToNext(98)).toBe(218365296);
    expect(grantExperience({ level: 98, exp: 0 }, 218365297, BASE_LEVEL_CAP, baseExperienceToNext))
      .toEqual({ level: 99, exp: 0 });
  });

  it('保留舊存檔的有效進度，並還原舊染色與初心者', () => {
    const character = createCharacter(draft, context);
    expect(normalizeCharacter({ ...character, job: 'novice', look: { ...character.look, cloth: 5 }, levelRules: 1 }))
      .toMatchObject({ job: 'swordsman', look: { cloth: 2 }, levelRules: 5 });
    expect(normalizeCharacter({ ...character, jobLevel: Number.MAX_SAFE_INTEGER, levelRules: 4 }).jobLevel).toBe(50);
  });

  it('交換欄位、重新排列與結算時保留輸入狀態', () => {
    const first = createCharacter(draft, context);
    const second = createCharacter({ ...draft, name: '卡娜', slot: 1 }, { ...context, id: 'char-2', characters: [first] });
    expect(moveCharacter([first, second], first.id, 1).map(({ slot }) => slot)).toEqual([1, 0]);
    expect(renameCharacter([first, second], first.id, second.name)[0]).toBe(first);
    expect(removeCharacter([first, second], first.id)).toEqual([second]);
    const played = settleCharacterRun(second, {
      time: 12.5, level: 4, kills: 14, win: true, baseExp: 33, jobExp: 10,
      stage: 'prontera', stageFinalBoss: 'mastering', mvps: ['mastering'],
    });
    expect(played).toMatchObject({
      level: 2, jobLevel: 2, stagesCleared: ['prontera'], mvpsDefeated: ['mastering'],
      record: { bestTime: 12, bestLevel: 4, totalKills: 14, runs: 1, wins: 1, totalTime: 12 },
    });
    expect(sortCharacters([first, played]).map(({ id, slot }) => [id, slot])).toEqual([['char-2', 0], ['char-1', 1]]);
    expect([first.slot, second.slot, second.level]).toEqual([0, 1, 1]);
  });
});
