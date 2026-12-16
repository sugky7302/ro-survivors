import { buildIncomingDamageView } from '../incoming-damage-view';
import type { BattleBossResult, BattleSummary } from '@game/stages';
import {
  type Character, type CharacterV1, BASE_LEVEL_CAP, activeAdvancement, advancedJobNameKey, jobLevelLimit, baseExperienceToNext, characterJob, jobExperienceToNext,
  statBudget,
} from '@game/characters';
import { getJob } from '@game/jobs';
import { buildSummaryDps } from './summary-dps';
import { buildSummaryLootItems } from '../loot/summary-loot';
import type { PauseSummaryView, SummaryBossView } from '@web/ui/pause-summary';
import type { BattleViewContext } from '@web/ui/arena-panels';

/** 以結算前後的角色快照計算等級差，重播時可省略結算後的角色。 */
export interface SummaryContext extends Pick<BattleViewContext, 'manifest' | 'translate' | 'label' | 'baseInitConfig'> {
  readonly character?: Character;
  readonly after?: CharacterV1;
}

/** 使用結算後的角色進度顯示職業名稱、等級與經驗條。 */
export function toSummaryView(
  context: SummaryContext, s: BattleSummary | null, convertedKafra?: number, goalLines?: readonly string[],
): PauseSummaryView | null {
  if (!s) return null;
  const { items: lootItems, cards: lootCards } = buildSummaryLootItems(
    s, context.manifest, (key, args) => context.label(key, args), context.translate.locale(), context.character?.job,
  );
  const { dps, totalDamage } = buildSummaryDps(s.damageBySkill, s.elapsedMs);

  // 升級結果：以結算前後的角色差值計算（與 settleCharacterRun 同一份結算，避免兩份邏輯）。
  const before = context.character;
  const after = context.after;
  const current = after ?? before;
  const oldLevel = before?.level ?? 1;
  const jobChanged = before !== undefined && current?.job !== before.job;
  const oldJobLevel = jobChanged ? 1 : (before?.jobLevel ?? 1);
  const newLevel = after?.level ?? oldLevel;
  const newJobLevel = after?.jobLevel ?? oldJobLevel;
  const jobId = current?.promotion ?? current?.job;
  const job = jobId && jobId !== 'novice' ? getJob(jobId) : undefined;
  const advanced = current && activeAdvancement(current);
  const jobName = advanced ? context.label(advancedJobNameKey(advanced)) : jobId
    ? context.label((current?.look.gender === 'f' ? job?.femaleNameKey : undefined) ?? job?.nameKey ?? jobId)
    : '';
  const rank = current ? (characterJob(current.job)?.rank ?? 1) : 1;
  const locksJobExperience = Boolean(current?.promotion) && rank === 1;
  const baseCap = BASE_LEVEL_CAP;
  const jobCap = jobLevelLimit(current, rank);
  const isBaseMax = newLevel >= baseCap;
  const isJobMax = !locksJobExperience && newJobLevel >= jobCap;
  let jobExpGained = s.jobExpGained;
  let jobExpNotice: PauseSummaryView['jobExpNotice'];
  if (jobChanged) {
    jobExpGained = 0;
    jobExpNotice = { key: 'battle.summary.jobExpPromotion' };
  } else if (locksJobExperience) {
    jobExpGained = 0;
    jobExpNotice = { key: 'battle.summary.jobExpLegacy' };
  } else if (oldJobLevel >= jobCap) {
    jobExpGained = 0;
    jobExpNotice = { key: 'battle.summary.jobExpMax' };
  } else if (isJobMax && before) {
    // 職業滿級後，結算只顯示實際用於升級的經驗。
    jobExpGained = -before.jobExp;
    for (let level = oldJobLevel; level < jobCap; level++) jobExpGained += jobExperienceToNext(level, current);
    jobExpGained = Math.round(jobExpGained);
  } else if (s.zeroJobExpStageCap) {
    const { level, rank } = s.zeroJobExpStageCap;
    jobExpNotice = {
      key: rank === 2 ? 'battle.summary.jobExpSecondJobStageCap' : 'battle.summary.jobExpStageCap',
      args: { lv: level },
    };
  } else if (s.jobExpRoundedToZero) {
    jobExpNotice = { key: 'battle.summary.jobExpRounded' };
  }

  const boss = s.boss && toBossView(s.boss, (key) => context.label(key));
  return {
    victory: s.victory,
    outcome: s.outcome,
    ...(boss && { boss }),
    oldBaseLevel: oldLevel,
    oldJobLevel,
    incomingDamage: s.incomingDamage && buildIncomingDamageView(s.incomingDamage, (key) => context.label(key)),
    cheatCommands: s.cheat?.commands,
    elapsedMs: s.elapsedMs,
    levelReached: s.levelReached,
    kills: s.kills,
    bossKills: s.bossKills,
    zenyEarned: s.zenyEarned,
    ...(!s.cheat && convertedKafra !== undefined && { convertedKafra }),
    jobName,
    hasExp: s.baseExpGained > 0 || s.jobExpGained > 0 || jobChanged || s.jobExpRoundedToZero === true,
    baseExpGained: s.baseExpGained,
    baseLevelsGained: newLevel - oldLevel,
    newBaseLevel: newLevel,
    statPointsGained: statBudget(newLevel) - statBudget(oldLevel),
    baseExpRatio: isBaseMax ? 1 : ((after?.exp ?? 0) / baseExperienceToNext(newLevel)),
    isBaseMaxLevel: isBaseMax,
    jobExpGained,
    ...(jobExpNotice && { jobExpNotice }),
    jobLevelsGained: newJobLevel - oldJobLevel,
    newJobLevel,
    talentPointsGained: newJobLevel - oldJobLevel,
    jobExpRatio: locksJobExperience ? 0 : (isJobMax ? 1 : ((after?.jobExp ?? 0) / jobExperienceToNext(newJobLevel, current))),
    isJobMaxLevel: isJobMax,
    lootItems,
    lootCards,
    ...(goalLines?.length ? { goalLines } : {}),
    dps,
    totalDamage,
    ...(s.endless ? {
      endless: {
        floorsNext: s.endless.floorsNext,
        score: s.endless.score,
        bestCombo: s.endless.bestCombo,
        startFloor: s.endless.startFloor,
        clearedFloors: s.endless.clearedFloors,
        pointsEarned: s.endless.pointsEarned,
        freePoints: (context.baseInitConfig?.towerProgress
          ? context.baseInitConfig.towerProgress.earned - context.baseInitConfig.towerProgress.spent
          : 0) + s.endless.pointsEarned,
      },
    } : {}),
  };
}

/** 換算首領剩餘血量與輸出差距；輸出已達所需時不給差距。 */
export function toBossView(boss: BattleBossResult, label: (key: string) => string): SummaryBossView {
  const { effectiveDps, requiredDps } = boss;
  const gap = requiredDps !== undefined && effectiveDps > 0 && requiredDps > effectiveDps
    ? requiredDps / effectiveDps - 1 : undefined;
  return {
    name: label(boss.nameKey),
    remainingRatio: boss.remainingRatio,
    effectiveDps,
    ...(requiredDps !== undefined && { requiredDps }),
    ...(gap !== undefined && { dpsGapRatio: gap }),
  };
}
