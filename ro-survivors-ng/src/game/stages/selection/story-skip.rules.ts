import { type AdvancedProfile, meetsRescueRequirements, rescueComplete } from '../../characters/advancement';
/**
 * 廣場跳過故事資格與進度結算純規則。
 * 來源對齊：
 * - `main-B5fPZH1M.js` `P3(charId, storyId)`（帳號內他角已通關判定、排除 dev 角色與已通關／已轉職角色）
 * - `main-B5fPZH1M.js` `aW(charId, storyId)` + `Rw(char, run)`（`baseExp: 0, jobExp: 0, skipped: true`、不計場數／勝場／時間、寫入 `stagesCleared`，僅 `storyOnly` 關卡如 `prt_castle` 寫入 `mvpsDefeated` 解鎖下一關 `geffen`）
 */

import {
  migrateStandalonePromotion, normalizeCharacter, settleCharacterRun,
} from '../../characters/character.rules';
import type { Character, CharacterV1 } from '../../characters/character.types';
import type { JobId } from '../../jobs/job.constants';
import { getSpecialStageById, getStageById } from '../stage.rules';

export const SkippableStoryId = {
  GlastRescue: 'glast_rescue',
  SunkenStory: 'sunken_story',
  PrtCastle: 'prt_castle',
} as const;

/** 可依已完成紀錄略過劇情的關卡識別碼。 */
export type SkippableStoryId = (typeof SkippableStoryId)[keyof typeof SkippableStoryId];

export const SKIPPABLE_STORY_IDS: readonly SkippableStoryId[] = Object.values(SkippableStoryId);

/** 記錄略過故事後可用的關卡與進度，略過時不發放經驗。 */
export interface StorySkipSettlement {
  readonly character: Character;
  /** 原作 `aW` 強制傳入 `baseExp: 0`，跳過故事絕不給基本經驗。 */
  readonly baseExpGained: 0;
  /** 原作 `aW` 強制傳入 `jobExp: 0`，跳過故事絕不給職業經驗。 */
  readonly jobExpGained: 0;
  /** 是否將終局 MVP 記入 `mvpsDefeated`（原作 `!(s.story) || s.storyOnly`：`prt_castle` 為 true、`sunken_story` 為 false）。 */
  readonly recordsFinalMvp: boolean;
  /** 跳過此故事後在關卡解鎖樹上對應解鎖的下一關卡（`sunken` 或 `geffen`）。 */
  readonly unlockedStageId: 'sunken' | 'geffen' | 'glast_heim';
}

/** 辨識支援跨角色略過的故事線。 */
export function isSkippableStoryId(stageId: string): stageId is SkippableStoryId {
  return stageId === SkippableStoryId.GlastRescue || stageId === SkippableStoryId.SunkenStory || stageId === SkippableStoryId.PrtCastle;
}

/** 檢查故事資格時只讀取角色身分與通關紀錄。 */
export type StorySkipRosterEntry = Pick<CharacterV1, 'id' | 'stagesCleared' | 'promotion' | 'glastRescued' | 'jobLevel' | 'mvpsDefeated'> & AdvancedProfile;

/** 判定是否為開發測試角色（同時相容原作 `char.dev` 與新版 `id === 'dev'`）。 */
export function isDevCharacter(character: Pick<StorySkipRosterEntry, 'id' | 'dev'>): boolean {
  return character.id === 'dev' || character.dev === true;
}

/** 判定單一角色是否已完成指定故事（對齊原作 `P3` 內部條件 `t(o)`）。 */
export function hasClearedStory(
  character: Pick<StorySkipRosterEntry, 'stagesCleared' | 'promotion' | 'glastRescued'> & AdvancedProfile,
  storyId: SkippableStoryId,
): boolean {
  if (storyId === SkippableStoryId.GlastRescue) return rescueComplete(character);
  return (character.stagesCleared ?? []).includes(storyId) || (storyId === SkippableStoryId.PrtCastle && Boolean(character.promotion));
}

/**
 * 判定指定角色是否可跳過故事（對齊原作 `P3(a, e)`）：
 * 1. 關卡必須為可跳過的故事。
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
  if (storyId === SkippableStoryId.GlastRescue && !meetsRescueRequirements(target)) return false;
  return roster.some(
    (other) => other.id !== characterId && !isDevCharacter(other) && hasClearedStory(other, storyId),
  );
}

/**
 * 依原作 `aW` + `Rw` 計算跳過故事後的角色進度變化（純函式，不讀寫 storage）：
 * - `baseExp = 0`、`jobExp = 0`（跳過故事不給經驗）。
 * - `skipped = true`（不增加 `runs`、`wins`、`totalTime`）。
 * - `stagesCleared` 加入 `storyId`。
 * - `sunken_story`（`story: true, storyOnly: false`）：不寫入 `drake` 至 `mvpsDefeated`，解鎖一般 `sunken`（`storyOk = true`），不越級解鎖 `byalan`。
 * - `prt_castle`（`storyOnly: true`）：寫入 `high_orc`，轉職後從 Job Lv 1 開始，並解鎖 `geffen`。
 */
export function settleStorySkip(
  character: Character,
  storyId: SkippableStoryId,
  promotion?: JobId,
): StorySkipSettlement {
  const normalized = normalizeCharacter(character);
  const stageDef = getStageById(storyId) ?? getSpecialStageById(storyId);
  const finalBoss = stageDef?.mvp?.id;
  const recordsFinalMvp = storyId === SkippableStoryId.PrtCastle;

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

  const updated = migrateStandalonePromotion({
    ...settled,
    ...(storyId === SkippableStoryId.GlastRescue && { glastRescued: true }),
    stagesCleared: [...new Set([...(settled.stagesCleared ?? []), storyId])],
    ...(storyId === SkippableStoryId.PrtCastle && promotion && !normalized.promotion ? { promotion } : {}),
  });

  return {
    character: updated,
    baseExpGained: 0,
    jobExpGained: 0,
    recordsFinalMvp,
    unlockedStageId: storyId === SkippableStoryId.GlastRescue ? 'glast_heim' : storyId === SkippableStoryId.SunkenStory ? 'sunken' : 'geffen',
  };
}
