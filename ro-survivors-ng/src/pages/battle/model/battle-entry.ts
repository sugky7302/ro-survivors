import { ACHIEVEMENT_STORAGE_KEY, normalizeAchievements, type AchievementProgress } from '@entities/achievement';
import { readAccountStash } from '@entities/account-stash';
import { normalizeCharacter, type CharacterV1 } from '@entities/character';
import { COSMETICS_STORAGE_KEY, parseCosmeticCollection, wornCosmetics } from '@entities/cosmetics';
import { DEFAULT_DIFFICULTY, type DifficultyConfig } from '@entities/difficulty';
import { hasEquippedForgeChoice } from '@entities/item';
import { getJob } from '@entities/job';
import { PET_STORAGE_KEY, parsePetCollection } from '@entities/pet';
import { readProgressValue } from '@entities/save-game';
import { evaluateStageUnlockById, getSpecialStageById, getStageById, STAGES } from '@entities/stage';
import { createTowerProgress, readTowerProgress, towerMaximumFloor } from '@entities/tower';
import { readExpandedContentSetting } from '@features/settings';
import { computeCharacterGearScore, preserveStageGearAccess } from '@features/inspect-gear';
import type { StoragePort } from '@shared/lib/storage';
import {
  type BattleInitConfig,
  type BattleSummary,
  STORY_MAPS,
  type StoryId,
} from '@widgets/battle-arena';
import type { RunRewards } from '@features/run-progress';

/** 取得戰鬥設定。穿戴的裝備等待升階選詞時拒絕入場。 */
export function battleConfig(
  storage: StoragePort, roster: readonly CharacterV1[], saved: CharacterV1,
  stageId: string, difficulty: DifficultyConfig, useIncense: boolean, resuming: boolean,
  towerStartFloor?: number,
): BattleInitConfig | null {
  const stash = readAccountStash(storage, roster);
  const protectedRoster = preserveStageGearAccess(storage, roster, stash);
  const character = normalizeCharacter(protectedRoster.find(({ id }) => id === saved.id) ?? saved);
  if (hasEquippedForgeChoice(stash.inventory, character.equipped)) return null;
  const story = isStoryId(stageId);
  const endless = stageId === 'endless';
  const storyParent = STAGES.find((stage) => stage.story === stageId || (stage.storyOnly && stage.id === stageId));
  const expandedContent = readExpandedContentSetting(storage);
  const stage = getStageById(stageId, expandedContent);
  if (!stage?.map && !story && !getSpecialStageById(stageId)) return null;

  let towerMaxFloor: number | undefined;
  let resolvedTowerFloor: number | undefined;
  let towerProgress: ReturnType<typeof createTowerProgress> | undefined;
  if (endless) {
    const activeJob = getJob(character.promotion ?? character.job) ?? getJob(character.job);
    const advanced = Boolean(character.promotion) || (activeJob?.rank ?? 1) >= 2;
    const maxFloor = towerMaximumFloor({ advanced, defeatedMvpIds: character.mvpsDefeated ?? [] });
    if (maxFloor <= 0) return null;
    towerProgress = readTowerProgress(character['endless']) ?? createTowerProgress();
    towerMaxFloor = maxFloor;
    const requested = towerStartFloor ?? towerProgress.reached;
    resolvedTowerFloor = Math.max(1, Math.min(maxFloor, Math.trunc(requested)));
  }

  const gated = storyParent ?? stage;
  if (gated && (!resuming || gated.requiresPromotion)) {
    const unlock = evaluateStageUnlockById({
      ...character, gearScore: computeCharacterGearScore(character, stash),
    }, gated.id, expandedContent);
    if (!unlock?.unlocked || unlock.closed || (!story && !unlock.storyOk)) return null;
  }
  const achievements = normalizeAchievements(
    readProgressValue(storage, ACHIEVEMENT_STORAGE_KEY) as Partial<AchievementProgress> | undefined,
    roster.map(normalizeCharacter),
  );
  return {
    achievementProgress: achievements,
    character, stash, stageId,
    difficulty: story || endless ? DEFAULT_DIFFICULTY : difficulty,
    isStory: story, useIncense, expandedContent, standaloneBalanceRules: true,
    expansionGearRules: true,
    pets: parsePetCollection(readProgressValue(storage, PET_STORAGE_KEY)),
    wornCosmetics: wornCosmetics(parseCosmeticCollection(readProgressValue(storage, COSMETICS_STORAGE_KEY)), saved.id),
    ...(endless ? { towerStartFloor: resolvedTowerFloor, towerMaxFloor, towerProgress, towerFloorsMode: towerStartFloor !== undefined } : {}),
  };
}

export function isStoryId(id: string): id is StoryId {
  return Object.hasOwn(STORY_MAPS, id);
}

/** 將完成的戰鬥轉為一次交付的帳號獎勵。 */
export function battleRewards(summary: BattleSummary, completedStory?: string): RunRewards {
  const mvps = completedStory === 'prt_castle'
    ? [...new Set([...summary.mvpsDefeated, 'high_orc'])]
    : summary.mvpsDefeated;
  return {
    win: summary.victory, time: summary.elapsedMs / 1000, level: summary.levelReached, kills: summary.kills,
    stage: summary.stageId, mvps, baseExp: summary.baseExpGained, jobExp: summary.jobExpGained,
    gear: summary.lootGear, cards: summary.lootCards, eggs: summary.lootEggs, jewels: summary.lootJewels,
    balls: summary.runBalls, kafra: summary.kafraEarned, zeny: summary.zenyEarned, killsBy: summary.killsByMonster, completedStory,
    ...(summary.endless ? {
      endless: {
        highestClearedFloor: summary.endless.highestClearedFloor,
        pointsEarned: summary.endless.pointsEarned,
        score: summary.endless.score,
      },
    } : {}),
  };
}
