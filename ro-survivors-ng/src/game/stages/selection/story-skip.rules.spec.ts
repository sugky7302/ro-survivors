import { describe, expect, it } from 'vitest';

import { CURRENT_LEVEL_RULES } from '../../characters/character-growth.rules';
import { normalizeCharacter } from '../../characters/character.rules';
import type { Character, CharacterV1 } from '../../characters/character.types';
import { canSkipStory, hasClearedStory, settleStorySkip } from './story-skip.rules';
import { evaluateStageUnlockById } from '../stage.rules';

/** 建立可覆寫通關與轉職進度的測試角色。 */
function makeChar(id: string, overrides: Partial<CharacterV1> = {}): Character {
  return normalizeCharacter({
    id,
    slot: 0,
    name: id,
    job: 'swordsman',
    level: 20,
    exp: 123,
    jobLevel: 15,
    jobExp: 45,
    levelRules: CURRENT_LEVEL_RULES,
    look: { gender: 'm', cloth: 0, hair: 1, hairColor: 0 },
    record: { runs: 4, wins: 3, totalKills: 200, bestTime: 600, bestLevel: 18, bestKills: 90, totalTime: 1800 },
    mvpsDefeated: ['mastering', 'golden_thief_bug'],
    stagesCleared: [],
    ...overrides,
  });
}

describe('story-skip.rules（對齊原作 P3 / aW / Rw / Ym）', () => {
  it('canSkipStory：需要同帳號另一名非 dev 角色已通關，且排除已通關／dev／非故事關卡', () => {
    const novice = makeChar('alt');
    const veteran = makeChar('main', { stagesCleared: ['sunken_story'], promotion: 'knight' });
    const devChar = { ...makeChar('dev', { stagesCleared: ['sunken_story'], promotion: 'knight' }), dev: true };

    expect(canSkipStory([novice, veteran], 'alt', 'sunken_story')).toBe(true);
    expect(canSkipStory([novice, veteran], 'alt', 'prt_castle')).toBe(true);
    // 只有 dev 角色通關不可解鎖跳過
    expect(canSkipStory([novice, devChar], 'alt', 'sunken_story')).toBe(false);
    // dev 角色本身不可跳過（原作 !n.dev）
    expect(canSkipStory([devChar, veteran], 'dev', 'sunken_story')).toBe(false);
    // 已通關／已轉職不可再跳過
    expect(canSkipStory([novice, veteran], 'main', 'sunken_story')).toBe(false);
    expect(canSkipStory([novice, veteran], 'main', 'prt_castle')).toBe(false);
    // 非故事關卡不可跳過
    expect(canSkipStory([novice, veteran], 'alt', 'prontera')).toBe(false);
    expect(hasClearedStory(veteran, 'prt_castle')).toBe(true);
  });

  it('跳過 sunken_story：EXP 為 0、不增加場數，解鎖 sunken 一般關卡但不寫入 drake MVP', () => {
    const before = makeChar('alt', { mvpsDefeated: ['mastering', 'golden_thief_bug'] });
    const beforeSunken = evaluateStageUnlockById(
      { mvpsDefeated: before.mvpsDefeated, stagesCleared: before.stagesCleared, gearScore: 500, jobLevel: 15 },
      'sunken',
    );
    expect(beforeSunken?.storyOk).toBe(false);

    const result = settleStorySkip(before, 'sunken_story');

    expect(result.baseExpGained).toBe(0);
    expect(result.jobExpGained).toBe(0);
    expect(result.recordsFinalMvp).toBe(false);
    expect(result.character.level).toBe(before.level);
    expect(result.character.exp).toBe(before.exp);
    expect(result.character.jobLevel).toBe(before.jobLevel);
    expect(result.character.jobExp).toBe(before.jobExp);
    expect(result.character.record.runs).toBe(before.record.runs);
    expect(result.character.record.wins).toBe(before.record.wins);
    expect(result.character.record.totalTime).toBe(before.record.totalTime);
    expect(result.character.stagesCleared).toContain('sunken_story');
    expect(result.character.mvpsDefeated).not.toContain('drake');

    const afterSunken = evaluateStageUnlockById(
      {
        mvpsDefeated: result.character.mvpsDefeated,
        stagesCleared: result.character.stagesCleared,
        gearScore: 500,
        jobLevel: 15,
      },
      'sunken',
    );
    expect(afterSunken?.storyOk).toBe(true);
    expect(afterSunken?.unlocked).toBe(true);

    // 未擊敗沉船一般 MVP drake，不可越級解鎖海底洞窟 byalan
    const afterByalan = evaluateStageUnlockById(
      {
        mvpsDefeated: result.character.mvpsDefeated,
        stagesCleared: result.character.stagesCleared,
        gearScore: 500,
        jobLevel: 15,
      },
      'byalan',
    );
    expect(afterByalan?.mvpOk).toBe(false);
  });

  it('跳過 prt_castle：EXP 為 0、寫入 high_orc MVP 與轉職，關閉 prt_castle 並解鎖下一關 geffen', () => {
    const before = makeChar('alt', {
      jobLevel: 20,
      mvpsDefeated: ['mastering', 'golden_thief_bug', 'drake', 'kraken', 'eddga', 'moonlight'],
    });
    const beforeGeffen = evaluateStageUnlockById(
      {
        mvpsDefeated: before.mvpsDefeated,
        stagesCleared: before.stagesCleared,
        gearScore: 999,
        jobLevel: 20,
      },
      'geffen',
    );
    expect(beforeGeffen?.mvpOk).toBe(false);
    expect(beforeGeffen?.unlocked).toBe(false);

    const result = settleStorySkip(before, 'prt_castle', 'knight');

    expect(result.baseExpGained).toBe(0);
    expect(result.jobExpGained).toBe(0);
    expect(result.recordsFinalMvp).toBe(true);
    expect(result.character.level).toBe(before.level);
    expect(result.character.exp).toBe(before.exp);
    expect(result.character).toMatchObject({
      job: 'knight', jobLevel: 1, jobExp: 0,
      standalonePromotion: { version: 1, baseJob: 'swordsman', baseJobLevel: before.jobLevel, baseJobExp: before.jobExp },
    });
    expect(result.character.record.runs).toBe(before.record.runs);
    expect(result.character.record.wins).toBe(before.record.wins);
    expect(result.character.stagesCleared).toContain('prt_castle');
    expect(result.character.mvpsDefeated).toContain('high_orc');
    expect(result.character.promotion).toBe('knight');

    const afterCastle = evaluateStageUnlockById(
      {
        mvpsDefeated: result.character.mvpsDefeated,
        stagesCleared: result.character.stagesCleared,
        promotion: result.character.promotion,
        gearScore: 999,
        jobLevel: 20,
      },
      'prt_castle',
    );
    expect(afterCastle?.closed).toBe(true);

    const afterGeffen = evaluateStageUnlockById(
      {
        mvpsDefeated: result.character.mvpsDefeated,
        stagesCleared: result.character.stagesCleared,
        promotion: result.character.promotion,
        gearScore: 999,
        jobLevel: 20,
      },
      'geffen',
    );
    expect(afterGeffen?.mvpOk).toBe(true);
    expect(afterGeffen?.unlocked).toBe(true);
  });
});
