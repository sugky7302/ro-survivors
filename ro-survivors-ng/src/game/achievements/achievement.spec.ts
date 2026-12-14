import { describe, expect, it } from 'vitest';
import { TOWER_DYE_REWARDS, nextTowerDyeReward } from '../cosmetics';
import { PET_CATALOG, PET_INTIMACY_TIERS, parsePetCollection } from '../pets';

import {
  ACHIEVEMENT_CATALOG, ACHIEVEMENT_CATEGORIES, ACHIEVEMENT_PERKS, achievementPoints, activeAchievementPerks,
  buyAchievementPerk, expeditionBanishAccess, completedAchievements, markAchievementsSeen, measureAchievement, normalizeAchievements,
  petAchievementInputs, progressionDyes, settleAchievementRun, unlockAchievementDye, unseenAchievements,
  type AchievementCharacter, type AchievementRun,
} from './index';

describe('成就規則', () => {
  it('只計入已持有的一般寵物，親密度達標才計入忠誠成就', () => {
    expect(petAchievementInputs(undefined)).toEqual({ pets: [], loyalPets: [] });
    const threshold = PET_INTIMACY_TIERS[2].min;
    const collection = parsePetCollection({ pets: {
      lunatic: { intimacy: threshold },
      poring: { intimacy: threshold - 1 },
      dark_snake_lord: { intimacy: threshold },
      unknown: { intimacy: threshold },
    } });
    const inputs = petAchievementInputs(collection);
    expect(inputs).toEqual({ pets: ['poring', 'lunatic'], loyalPets: ['lunatic'] });
    const ids = completedAchievements(normalizeAchievements(), inputs).map(entry => entry.id);
    expect(ids).toContain('pets_loyal');
    expect(ids).not.toContain('pets_loyal_5');
  });

  it('寵物收藏與進化成就的識別碼和一般寵物目錄一致', () => {
    const eligible = PET_CATALOG.filter(pet => !pet.secret);
    for (const id of ['pets_1', 'pets_5', 'pets_12', 'pets_all', 'pets_evolve', 'pets_evolve_all']) {
      const rule = ACHIEVEMENT_CATALOG.find(entry => entry.id === id)?.measure;
      const expected = eligible.filter(pet => !id.startsWith('pets_evolve') || pet.from);
      expect(rule?.kind === 'count' && rule.ids?.slice().sort(), id)
        .toEqual(expected.map(pet => pet.id).sort());
    }
  });

  it('舊存檔的塔樓染色編號和名稱只登記一次，不重複領取', () => {
    const legacy = TOWER_DYE_REWARDS.flatMap(({ dyeId, name }) => [dyeId, name]);
    const dyes = progressionDyes([...legacy, 31, 'Shadow']);
    expect(dyes).toEqual(['Bronze Sentry', 'Blood Savage', 'Black Guard', 'Shadow']);
    expect(nextTowerDyeReward(60, dyes)).toBeUndefined();
  });

  it('完整收錄 6 類、117 個成就、240 點與 5 項特權', () => {
    expect(ACHIEVEMENT_CATEGORIES).toHaveLength(6);
    expect(ACHIEVEMENT_CATALOG).toHaveLength(117);
    expect(new Set(ACHIEVEMENT_CATALOG.map(({ id }) => id)).size).toBe(117);
    expect(ACHIEVEMENT_CATALOG.reduce((sum, { points }) => sum + points, 0)).toBe(240);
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

it('局外放逐僅採帳號已購階級，局內停用不會撤銷資格', () => {
  const locked = normalizeAchievements({ perks: { banish_up: 2 } });
  expect(expeditionBanishAccess(locked).unlocked).toBe(false);
  expect(buyAchievementPerk(locked, 'banish')).toBe(locked);
  for (const banish of [1, 2]) {
    const progress = normalizeAchievements({ perks: { banish }, perksOff: ['banish'] });
    expect(expeditionBanishAccess(progress).unlocked).toBe(true);
    expect(progress.perks.banish).toBe(banish);
  }
});
