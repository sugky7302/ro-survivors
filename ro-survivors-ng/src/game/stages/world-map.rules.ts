import { isAwakened } from '../characters/character-growth.rules';
import { activeAdvancement, rescueComplete } from '../characters/advancement';
import { getJob, isJobId, isSecondJob } from '../jobs/jobs.rules';
import { towerMaximumFloor } from '../modes/endless-tower/floors.rules';
import type { StageUnlockProgressInput, StageUnlockStatus } from './stage.types';
import { MVP_SUBSTITUTES } from './stages.catalog';
import { EntryLock, JobMilestone, WorldEntryMode } from './world-map.constants';
import type { WorldEntry } from './world-map.catalog';
import { parseLevelRange } from '../monsters/monster-level.rules';

/** 保留舊存檔中可替代指定 MVP 的擊殺紀錄。 */
export function hasDefeatedMvp(mvpsDefeated: readonly string[], mvpId: string): boolean {
  return mvpsDefeated.includes(mvpId) ||
    (MVP_SUBSTITUTES[mvpId] ?? []).some(id => mvpsDefeated.includes(id));
}

/** 將現行角色的職業轉為已取得的資格。尚未實作的路線不從等級、裝備或網址推定。 */
function characterMilestones(progress: StageUnlockProgressInput): readonly JobMilestone[] {
  const job = progress.promotion ?? progress.job;
  if (isAwakened(progress)) return [JobMilestone.Awakened];
  if (activeAdvancement(progress)) return [JobMilestone.Second, JobMilestone.AdvancedSecond];
  return job && isJobId(job) && isSecondJob(job) ? [JobMilestone.Second] : [];
}

/** 進階路線須明列等效資格。三轉與四轉可以回訪二轉地圖，但不因此取得其他職業的覺醒。 */
export function meetsMilestone(
  earned: readonly JobMilestone[], required: readonly JobMilestone[],
): boolean {
  return required.some(target => earned.includes(target) ||
    (target === JobMilestone.Third && earned.includes(JobMilestone.Fourth)) ||
    (target === JobMilestone.Second && earned.some(id =>
      id === JobMilestone.AdvancedSecond || id === JobMilestone.Third || id === JobMilestone.Fourth)));
}

/** 依塔樓現有規則取得可通行樓層。一般入場與塔樓選層須使用同一個上限。 */
export function unlockedTowerFloor(progress: StageUnlockProgressInput): number {
  const job = progress.promotion ?? progress.job;
  const rank = job && isJobId(job) ? getJob(job)?.rank : undefined;
  return towerMaximumFloor({ advanced: (rank ?? 1) >= 2, defeatedMvpIds: progress.mvpsDefeated ?? [] });
}

/** 地圖與正式新局共用同一份資格。舊 GS 僅供首次擷取舊版入場名單。 */
export function evaluateWorldEntry(
  progress: StageUnlockProgressInput, entry: WorldEntry, legacyGearScore = false,
): StageUnlockStatus {
  return evaluateEntryRequirements(progress, entry, characterMilestones(progress), legacyGearScore);
}

/** 只接受職業規則核發的里程碑。未開放的路線可用獨立測試資料驗證。 */
export function evaluateEntryRequirements(
  progress: StageUnlockProgressInput, entry: WorldEntry, milestones: readonly JobMilestone[], legacyGearScore = false,
): StageUnlockStatus {
  const { gate: stage, prerequisite: previous } = entry;
  const missing: EntryLock[] = [];
  const defeated = progress.mvpsDefeated ?? [];
  const cleared = progress.stagesCleared ?? [];
  const minimum = legacyGearScore ? stage?.legacyGsMin ?? stage?.gsMin : stage?.gsMin;
  const castle = entry.stageId === 'gl_knt01' || entry.stageId === 'gl_prison1';
  const gsOk = castle ? progress.gearScore >= (minimum ?? 0) : !stage || progress.gearScore >= (minimum ?? 0) ||
    (!legacyGearScore && !!progress.legacyStageGearAccess?.includes(stage.id)) ||
    (stage.id !== 'louyang' && !stage.requiresPromotion && !!progress.forgeStageEligibility?.includes(stage.id));
  const baseOk = !entry.baseLevelMin || (progress.level ?? 0) >= entry.baseLevelMin;
  const jobOk = !stage?.jobLvMin || progress.jobLevel >= stage.jobLvMin;
  const promotionOk = (!stage?.requiresPromotion || meetsMilestone(milestones, [JobMilestone.Second])) &&
    (!entry.anyMilestone || meetsMilestone(milestones, entry.anyMilestone));
  const rescue = entry.stageId === 'glast_rescue';
  const defeatedMvp = rescue ? defeated.includes('baphomet') : !previous || hasDefeatedMvp(defeated, previous.mvp.id);
  const clearOk = !stage?.requirePrerequisiteClear || (!!previous && cleared.includes(previous.id));
  const storyOk = entry.stageId === 'glast_heim' || entry.mode === WorldEntryMode.Story || !stage?.story || cleared.includes(stage.story);
  const freeHunt = entry.mode === WorldEntryMode.Hunt && entry.stageId !== 'glast_rescue';
  const closed = !!stage?.storyOnly && (!!progress.promotion || cleared.includes(stage.id));

  if (!gsOk) missing.push(EntryLock.GearScore);
  if (!baseOk) missing.push(EntryLock.BaseLevel);
  if (!jobOk) missing.push(EntryLock.JobLevel);
  if (!promotionOk) missing.push(EntryLock.Milestone);
  if (!defeatedMvp) missing.push(EntryLock.Mvp);
  if (!clearOk) missing.push(EntryLock.Clear);
  if (entry.mode === WorldEntryMode.Tower && !unlockedTowerFloor(progress)) missing.push(EntryLock.Tower);
  if (freeHunt && stage) {
    // 古城高階樓層另要求前一層的 MVP 與當前裝備分數。
    const minimum = Math.max(entry.baseLevelMin ?? 0, parseLevelRange(stage.levels).min);
    const levelMissing: EntryLock[] = progress.level !== undefined && progress.level < minimum ? [EntryLock.BaseLevel] : [];
    if (castle) levelMissing.push(...missing);
    return {
      needMvpStage: previous ?? null, mvpOk: defeatedMvp && clearOk, gsOk, jobOk,
      ...(stage.requiresPromotion || entry.anyMilestone ? { promotionOk } : {}),
      levelMin: minimum, levelOk: !levelMissing.includes(EntryLock.BaseLevel),
      unlocked: !levelMissing.length, closed: false, storyOk: true, missing: levelMissing, canEnter: !levelMissing.length,
      cleared: hasDefeatedMvp(defeated, stage.mvp.id),
    };
  }
  // 選關卡片仍可用來啟動尚未完成的劇情。實際出發須另檢查劇情與關閉狀態。
  const unlocked = missing.length === 0;
  if (!storyOk) missing.push(EntryLock.Story);
  if (closed) missing.push(EntryLock.Closed);
  return {
    needMvpStage: previous ?? null, mvpOk: defeatedMvp && clearOk, gsOk, jobOk,
    ...(stage?.requiresPromotion || entry.anyMilestone ? { promotionOk } : {}),
    unlocked, closed, storyOk, missing, canEnter: !missing.length,
    cleared: rescue ? rescueComplete(progress) : stage ? hasDefeatedMvp(defeated, stage.mvp.id) : false,
  };
}
