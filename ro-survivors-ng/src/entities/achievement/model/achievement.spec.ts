import { describe, expect, it } from 'vitest';

import {
  ACHIEVEMENT_CATALOG, ACHIEVEMENT_CATEGORIES, ACHIEVEMENT_PERKS, achievementPoints, activeAchievementPerks,
  buyAchievementPerk, completedAchievements, markAchievementsSeen, measureAchievement, normalizeAchievements,
  settleAchievementRun, unlockAchievementDye, unseenAchievements, type AchievementCharacter, type AchievementRun,
} from '../index';

describe('成就規則', () => {
  it('完整收錄 6 類、115 個成就、236 點與 5 項特權', () => {
    expect(ACHIEVEMENT_CATEGORIES).toHaveLength(6);
    expect(ACHIEVEMENT_CATALOG).toHaveLength(115);
    expect(new Set(ACHIEVEMENT_CATALOG.map(({ id }) => id)).size).toBe(115);
    expect(ACHIEVEMENT_CATALOG.reduce((sum, { points }) => sum + points, 0)).toBe(236);
    expect(ACHIEVEMENT_PERKS.map(({ cost }) => cost)).toEqual([
      [3, 4, 5, 6, 7, 8, 9], [2, 3, 3, 4, 4, 5, 5, 6, 6, 7], [3, 4, 6, 8], [4, 7], [4, 7, 10],
    ]);
  });

  it('從舊角色補齊進度，保留既有總數並排除 dev', () => {
    const character: AchievementCharacter = {
      id: 'char-1', job: 'swordsman', level: 12, jobLevel: 9, promotion: 'knight',
      record: { totalKills: 20, runs: 1, wins: 1 }, stagesCleared: ['prontera'], mvpsDefeated: ['mastering'],
    };
    const state = normalizeAchievements({ totalKills: 200 }, [character, { ...character, id: 'dev', level: 99 }]);
    expect(state).toMatchObject({ totalKills: 200, runs: 1, wins: 1, maxLevel: 12, maxJobLevel: 9,
      jobs: ['swordsman'], promotions: ['knight'], stages: ['prontera'], kills: { mastering: 1 } });
  });

  it('只計算一般結算，且首領擊殺採用既有計數', () => {
    const progress = normalizeAchievements();
    const run: AchievementRun = { characterId: 'char-1', job: 'mage', kills: 12, win: true, killsBy: { eclipse: 2 }, mvps: ['eclipse', 'toad'] };
    expect(settleAchievementRun(progress, { ...run, skipped: true })).toBe(progress);
    expect(settleAchievementRun(progress, { ...run, characterId: 'dev' })).toBe(progress);
    const settled = settleAchievementRun(progress, run);
    expect(settled).toMatchObject({ kills: { eclipse: 2, toad: 1 }, totalKills: 12, runs: 1, wins: 1, jobs: ['mage'] });
    const definition = ACHIEVEMENT_CATALOG.find(({ id }) => id === 'minis_prontera');
    if (!definition) throw new Error('找不到首領成就。');
    expect(measureAchievement(definition, settled)).toBe(2);
  });

  it.each(['orc_hero', 'baphomet'])('%s 首領成就依帳號累計擊殺發放 1／2／3 點', (id) => {
    const character: AchievementCharacter = {
      id: 'char-1', job: 'mage', level: 1, jobLevel: 1, mvpsDefeated: [id],
      record: { totalKills: 0, runs: 0, wins: 0 },
    };
    const initial = normalizeAchievements({ kills: { baphomet_jr: 30 } }, [character]);
    expect(completedAchievements(initial).map((entry) => [entry.id, entry.points])).toEqual([
      [`mvp_${id}_1`, 1],
    ]);
    const prior = normalizeAchievements({ kills: { [id]: 9 } }, [character]);
    expect(prior.kills[id]).toBe(9);
    const ten = settleAchievementRun(prior, {
      characterId: 'char-1', job: 'mage', kills: 1, killsBy: { [id]: 1 }, mvps: [id], win: true,
    });
    expect(ten.kills[id]).toBe(10);
    expect(achievementPoints(ten).earned).toBe(3);
    const thirty = settleAchievementRun(ten, {
      characterId: 'char-1', job: 'mage', kills: 20, killsBy: { [id]: 20 }, mvps: [id], win: true,
    });
    expect(completedAchievements(thirty).map((entry) => [entry.id, entry.points])).toEqual([
      [`mvp_${id}_1`, 1], [`mvp_${id}_10`, 2], [`mvp_${id}_30`, 3],
    ]);
    expect(achievementPoints(thirty).earned).toBe(6);
  });

  it('依完成點數購買特權，並讀取使用者已停用的特權', () => {
    const progress = normalizeAchievements({ stages: ['prontera', 'sewer', 'prontera'] });
    expect(completedAchievements(progress).map(({ id }) => id)).toEqual(['clear_prontera', 'clear_sewer']);
    expect(unseenAchievements(progress)).toHaveLength(2);
    expect(unseenAchievements(markAchievementsSeen(progress))).toEqual([]);
    const bought = buyAchievementPerk(progress, 'reroll');
    expect(achievementPoints(bought)).toEqual({ earned: 4, spent: 3, available: 1 });
    expect(buyAchievementPerk(bought, 'reroll')).toBe(bought);
    expect(activeAchievementPerks(bought).reroll).toBe(1);
    expect(activeAchievementPerks({ ...bought, perksOff: ['reroll'] }).reroll).toBe(0);

    // 滿階能力不可再購買，不應變更點數或狀態（banish_up 上限 2 階：[4, 7]）
    const maxed = normalizeAchievements({
      stages: ['prontera', 'sewer', 'geffen', 'payon', 'anthell', 'byalan', 'mjolnir', 'glast_heim', 'amatsu'],
      perks: { banish_up: 2 },
    });
    expect(buyAchievementPerk(maxed, 'banish_up')).toBe(maxed);
  });

  it('保留已解鎖的染色且避免重複發放', () => {
    const progress = normalizeAchievements({ dyes: [17] });
    const unlocked = unlockAchievementDye(progress, 18);
    expect(unlocked.dyes).toEqual([17, 18]);
    expect(unlockAchievementDye(unlocked, 18)).toBe(unlocked);
    expect(unlockAchievementDye(unlocked, -1)).toBe(unlocked);
  });
});
