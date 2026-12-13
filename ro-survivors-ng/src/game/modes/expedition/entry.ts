import { DEFAULT_DIFFICULTY } from '../../difficulty/difficulty.catalog';
import { hasEquippedForgeChoice } from '../../equipment/forge.rules';
import { getJob } from '../../jobs/jobs.rules';
import type { BattleInitConfig } from '../../runtime/battle-init';
import { resolveStageStory } from '../../stages/registry';
import { STAGES } from '../../stages/stages.catalog';
import { evaluateStageUnlockById, getSpecialStageById, getStageById } from '../../stages/stage.rules';
import { towerMaximumFloor } from '../endless-tower/floors.rules';
import { createTowerProgress, readTowerProgress } from '../endless-tower/progress.rules';

/** 宿主從帳號讀取的入場資料。裝備分數必須使用同一份角色與倉庫。 */
export interface ExpeditionEntry extends Pick<BattleInitConfig,
  'character' | 'stash' | 'stageId' | 'difficulty' | 'pets' | 'wornCosmetics' | 'useIncense' | 'towerStartFloor'> {
  readonly achievements?: BattleInitConfig['achievementProgress'];
  readonly expandedContent: boolean;
  readonly resuming: boolean;
  readonly gearScore: number;
}

/** 核對遠征、故事與塔樓的入場資格。待選鍛造、無效地圖或條件不足時拒絕入場。 */
export function prepareExpedition(input: ExpeditionEntry): BattleInitConfig | null {
  const { character, stash, stageId, difficulty, useIncense, towerStartFloor, resuming, expandedContent, gearScore } = input;
  if (hasEquippedForgeChoice(stash.inventory, character.equipped)) return null;
  const story = Boolean(resolveStageStory(stageId));
  const endless = stageId === 'endless';
  const storyParent = STAGES.find((stage) => stage.story === stageId || (stage.storyOnly && stage.id === stageId));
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
      ...character, gearScore: gearScore,
    }, gated.id, expandedContent);
    if (!unlock?.unlocked || unlock.closed || (!story && !unlock.storyOk)) return null;
  }
  return {
    achievementProgress: input.achievements,
    character, stash, stageId,
    difficulty: story || endless ? DEFAULT_DIFFICULTY : difficulty,
    isStory: story, useIncense, expandedContent, standaloneBalanceRules: true,
    expansionGearRules: true,
    pets: input.pets,
    wornCosmetics: input.wornCosmetics,
    ...(endless ? { towerStartFloor: resolvedTowerFloor, towerMaxFloor, towerProgress, towerFloorsMode: towerStartFloor !== undefined } : {}),
  };
}
