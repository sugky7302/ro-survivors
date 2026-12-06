/**
 * 廣場跳過故事資格與進度結算純規則。
 * 來源對齊：
 * - `main-B5fPZH1M.js` `P3(charId, storyId)`（帳號內他角已通關判定、排除 dev 角色與已通關／已轉職角色）
 * - `main-B5fPZH1M.js` `aW(charId, storyId)` + `Rw(char, run)`（`baseExp: 0, jobExp: 0, skipped: true`、不計場數／勝場／時間、寫入 `stagesCleared`，僅 `storyOnly` 關卡如 `prt_castle` 寫入 `mvpsDefeated` 解鎖下一關 `geffen`）
 */

import {
  normalizeCharacter,
  settleCharacterRun,
  type Character,
  type CharacterJobId,
  type CharacterV1,
} from '@entities/character';
import { getSpecialStageById, getStageById } from '@entities/stage';

export type SkippableStoryId = 'sunken_story' | 'prt_castle';

export const SKIPPABLE_STORY_IDS: readonly SkippableStoryId[] = ['sunken_story', 'prt_castle'] as const;

export interface StorySkipSettlement {
  readonly character: Character;
  /** 原作 `aW` 強制傳入 `baseExp: 0`，跳過故事絕不給基本經驗。 */
  readonly baseExpGained: 0;
  /** 原作 `aW` 強制傳入 `jobExp: 0`，跳過故事絕不給職業經驗。 */
  readonly jobExpGained: 0;
  /** 是否將終局 MVP 記入 `mvpsDefeated`（原作 `!(s.story) || s.storyOnly`：`prt_castle` 為 true、`sunken_story` 為 false）。 */
  readonly recordsFinalMvp: boolean;
  /** 跳過此故事後在關卡解鎖樹上對應解鎖的下一關卡（`sunken` 或 `geffen`）。 */
  readonly unlockedStageId: 'sunken' | 'geffen';
}

export function isSkippableStoryId(stageId: string): stageId is SkippableStoryId {
  return stageId === 'sunken_story' || stageId === 'prt_castle';
}

export type StorySkipRosterEntry = Pick<CharacterV1, 'id' | 'stagesCleared' | 'promotion'> & {
  readonly dev?: unknown;
};

/** 判定是否為開發測試角色（同時相容原作 `char.dev` 與新版 `id === 'dev'`）。 */
export function isDevCharacter(character: Pick<StorySkipRosterEntry, 'id' | 'dev'>): boolean {
  return character.id === 'dev' || character.dev === true;
}

/** 判定單一角色是否已完成指定故事（對齊原作 `P3` 內部條件 `t(o)`）。 */
export function hasClearedStory(
  character: Pick<StorySkipRosterEntry, 'stagesCleared' | 'promotion'>,
  storyId: SkippableStoryId,
): boolean {
  return (character.stagesCleared ?? []).includes(storyId) || (storyId === 'prt_castle' && Boolean(character.promotion));
}

/**
 * 判定指定角色是否可跳過故事（對齊原作 `P3(a, e)`）：
 * 1. 關卡必須為可跳過的故事（`sunken_story` 或 `prt_castle`）。
 * 2. 目標角色須存在、非 `dev`、且尚未通關此故事（`prt_castle` 亦須尚未轉職）。
 * 3. 同帳號下至少有另一名非 `dev` 角色已通關此故事（或已轉職）。
 */
export function canSkipStory(
  roster: readonly StorySkipRosterEntry[],
  characterId: string,
  storyId: string,
): boolean {
  if (!isSkippableStoryId(storyId)) return false;
  const target = roster.find((entry) => entry.id === characterId);
  if (!target || isDevCharacter(target) || hasClearedStory(target, storyId)) return false;
  return roster.some(
    (other) => other.id !== characterId && !isDevCharacter(other) && hasClearedStory(other, storyId),
  );
}

/**
 * 依原作 `aW` + `Rw` 計算跳過故事後的角色進度變化（純函式，不讀寫 storage）：
 * - `baseExp = 0`、`jobExp = 0`（角色等級與經驗完全不變）。
 * - `skipped = true`（不增加 `runs`、`wins`、`totalTime`）。
 * - `stagesCleared` 加入 `storyId`。
 * - `sunken_story`（`story: true, storyOnly: false`）：不寫入 `drake` 至 `mvpsDefeated`，解鎖一般 `sunken`（`storyOk = true`），不越級解鎖 `byalan`。
 * - `prt_castle`（`storyOnly: true`）：寫入 `high_orc` 至 `mvpsDefeated` 並記錄二轉 `promotion`，關閉 `prt_castle`（`closed = true`）並解鎖下一關 `geffen`（`mvpOk = true`）。
 */
export function settleStorySkip(
  character: Character,
  storyId: SkippableStoryId,
  promotion?: CharacterJobId,
): StorySkipSettlement {
  const normalized = normalizeCharacter(character);
  const stageDef = getStageById(storyId) ?? getSpecialStageById(storyId);
  const finalBoss = stageDef?.mvp?.id;
  const recordsFinalMvp = storyId === 'prt_castle';

  const settled = settleCharacterRun(normalized, {
    skipped: true,
    win: true,
    level: 1,
    time: 0,
    kills: 0,
    baseExp: 0,
    jobExp: 0,
    mvps: finalBoss ? [finalBoss] : [],
    stageFinalBoss: finalBoss,
    countMvps: recordsFinalMvp,
  });

  const updated: Character = {
    ...settled,
    stagesCleared: [...new Set([...(settled.stagesCleared ?? []), storyId])],
    ...(storyId === 'prt_castle' && promotion && !normalized.promotion ? { promotion } : {}),
  };

  return {
    character: updated,
    baseExpGained: 0,
    jobExpGained: 0,
    recordsFinalMvp,
    unlockedStageId: storyId === 'sunken_story' ? 'sunken' : 'geffen',
  };
}
