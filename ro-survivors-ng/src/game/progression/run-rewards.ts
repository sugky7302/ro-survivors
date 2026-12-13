import { progressionDyes, type AchievementProgress } from '../achievements';
import { TOWER_DYE_REWARDS } from '../cosmetics/tower-dyes.catalog';
import type { CharacterRunResult, CharacterV1 } from '../characters';
import type { BattleSummary } from '../runtime/battle-summary';
import { resolveStageStory } from '../stages/registry';
import { getSpecialStageById, getStageById } from '../stages/stage.rules';
import type { StoryRewardChoice } from './story-rewards';

/** 本場結算資料。剩餘場內 Zeny 換成卡普拉點數後匯入共用錢包。 */
export interface RunRewards extends CharacterRunResult {
  /** 選用：本局結算唯一識別碼，避免重試或重複呼叫 `settle()` 時重複發獎。 */
  readonly settleId?: string;
  /** 新版固定獎勵使用依部位替換的底材效果。 */
  readonly affixPoolRules?: 1 | 2;
  readonly cheated?: boolean;
  readonly gear: readonly unknown[];
  readonly cards: readonly number[];
  readonly eggs: readonly number[];
  readonly jewels?: readonly unknown[];
  readonly balls?: readonly number[];
  readonly kafra?: number;
  readonly zeny?: number;
  readonly killsBy?: Readonly<Record<string, number>>;
  readonly completedStory?: string;
  readonly storyChoice?: StoryRewardChoice;
  readonly endless?: {
    readonly highestClearedFloor: number;
    readonly pointsEarned: number;
    readonly score: number;
  };
}

/** 將完成的戰鬥轉為一次交付的帳號獎勵。 */
export function battleRewards(summary: BattleSummary, completedStory?: string): RunRewards {
  const completionBoss = completedStory && resolveStageStory(completedStory)?.completionBossId;
  const mvps = completionBoss
    ? [...new Set([...summary.mvpsDefeated, completionBoss])]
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

/** 只有其他正式角色已通關時才允許跳過劇情。跳過不消耗當前單局快照。 */
export function skippedStoryRewards(
  roster: readonly CharacterV1[], characterId: string, stage: string, choice: StoryRewardChoice,
): RunRewards | undefined {
  if (stage !== 'sunken_story' && stage !== 'prt_castle') return;
  const cleared = (character: CharacterV1) => character.stagesCleared?.includes(stage) ||
    (stage === 'prt_castle' && !!character.promotion);
  const character = roster.find(({ id }) => id === characterId);
  if (!character || cleared(character) || !roster.some((entry) =>
    entry.id !== characterId && entry.id !== 'dev' && cleared(entry))) return;
  const finalBoss = (getStageById(stage) ?? getSpecialStageById(stage))?.mvp?.id;
  return {
    completedStory: stage, storyChoice: choice, stage, skipped: true, win: true, affixPoolRules: 2,
    level: 1, time: 0, kills: 0, baseExp: 0, jobExp: 0,
    mvps: finalBoss ? [finalBoss] : [], gear: [], cards: [], eggs: [],
  };
}

/** 只依已通過的完整樓層列出本次可領的染色。 */
export function clearedTowerDyes(floor: number): readonly string[] {
  if (!Number.isSafeInteger(floor)) return [];
  return TOWER_DYE_REWARDS.filter(reward => reward.floor <= floor).map(reward => reward.name);
}

/** 依角色進度補齊舊染色。正式角色的染色有變更時才產生寫入資料。 */
export function planRunDyes(
  character: CharacterV1, saved: Partial<AchievementProgress> | undefined, names: readonly string[],
) {
  if (character.id === 'dev' || character['dev']) return;
  const dyes = progressionDyes(saved?.dyes, [character]);
  const granted = names.filter(name => !dyes.includes(name));
  const updated = [...dyes, ...granted];
  if (JSON.stringify(updated) === JSON.stringify(saved?.dyes)) return;
  return { granted, progress: { ...saved, dyes: updated } };
}
