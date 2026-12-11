/**
 * 關卡解鎖與查詢純規則函式。
 * 來源對齊：main-B5fPZH1M.js (Xm, Ym, Ch, xn, Th, BA)
 * 不直接存取 localStorage，僅提供儲存鍵值產生與純陣列正規化。
 */

import { isJobId, isSecondJob, type JobId } from '@entities/job/@x/stage';
import {
  EXPANDED_STAGES, EXPANDED_STAGE_ENCOUNTERS, EXPANSION_GEAR_DROPS, EXPANSION_GEAR_SOURCES, MVP_SUBSTITUTES,
  PYRAMID_GEAR_SOURCES, SPECIAL_STAGES, STAGES, STAGES_SEEN_KEY_PREFIX, STAGE_ENCOUNTERS,
} from './stage-catalog';
import type { StageEncounterDetails } from './stage-encounters.schema';
import type { SpecialStageDefinition, StageBossSpawn, StageDefinition, StageTier } from './stages.schema';
import type { StageUnlockProgressInput, StageUnlockStatus } from './types';
import { STANDALONE_WEAPON_DROPS } from './standalone-weapon-drops';

const expandedStageIds = new Set(EXPANDED_STAGES.map(({ id }) => id));
const stagesWithExpansion = [
  ...STAGES.filter(({ id }) => !expandedStageIds.has(id)),
  ...EXPANDED_STAGES,
];
const encountersWithExpansion: Readonly<Partial<Record<string, StageEncounterDetails>>> = {
  ...STAGE_ENCOUNTERS,
  ...EXPANDED_STAGE_ENCOUNTERS,
};

/** 擴充圖鑑掉落來源，讓金字塔同來源的怪物同步顯示新武器。 */
function withStandaloneWeapons(
  entries: Readonly<Partial<Record<string, StageEncounterDetails>>>,
): Readonly<Partial<Record<string, StageEncounterDetails>>> {
  const updated = { ...entries };
  for (const [id, entry] of Object.entries(entries)) {
    const drops = STANDALONE_WEAPON_DROPS[PYRAMID_GEAR_SOURCES[id] ?? id];
    if (entry && drops) updated[id] = { ...entry, gear: [...new Set([...entry.gear, ...drops.map((drop) => drop.id)])] };
  }
  return updated;
}

const standaloneEncounters = withStandaloneWeapons(STAGE_ENCOUNTERS);
const standaloneExpandedEncounters = withExpansionGear(withStandaloneWeapons(encountersWithExpansion));

/** 合併擴充遭遇的裝備預覽，保留各怪物自己的卡片與其他預覽資料。 */
function withExpansionGear(
  entries: Readonly<Partial<Record<string, StageEncounterDetails>>>,
): Readonly<Partial<Record<string, StageEncounterDetails>>> {
  const updated = { ...entries };
  const monsterIds = new Set([...Object.keys(EXPANSION_GEAR_DROPS), ...Object.keys(EXPANSION_GEAR_SOURCES)]);
  for (const id of monsterIds) {
    const entry = entries[id];
    const added = EXPANSION_GEAR_DROPS[id] ?? [];
    const sourceId = EXPANSION_GEAR_SOURCES[id];
    const inherited = sourceId ? STAGE_ENCOUNTERS[sourceId]?.gear ?? [] : [];
    const gear = [...new Set([...(entry?.gear ?? []), ...added.map((drop) => drop.id), ...inherited])];
    updated[id] = { ...entry, gear };
  }
  return updated;
}

/** 依擴充內容設定取得關卡遭遇與掉寶預覽。 */
export function getStageEncounters(
  expandedContent = false,
): Readonly<Partial<Record<string, StageEncounterDetails>>> {
  return expandedContent ? standaloneExpandedEncounters : standaloneEncounters;
}

/** 依擴充內容設定取得可列出的關卡。擴充版會取代相同 ID 的原作預告。 */
export function listStages(expandedContent = false): readonly StageDefinition[] {
  return expandedContent ? stagesWithExpansion : STAGES;
}

/** 依關卡 ID 查詢一般／季節關卡定義 */
export function getStageById(stageId: string, expandedContent = false): StageDefinition | undefined {
  return listStages(expandedContent).find((stage) => stage.id === stageId);
}

/** 依關卡 ID 查詢索引位置（找不到回傳 -1） */
export function getStageIndexById(stageId: string, expandedContent = false): number {
  return listStages(expandedContent).findIndex((stage) => stage.id === stageId);
}

/** 依 ID 查詢劇情或特殊模式關卡（sunken_story / endless / mvp_arena） */
export function getSpecialStageById(stageId: string): SpecialStageDefinition | undefined {
  return SPECIAL_STAGES[stageId];
}

/** 依場次版本取得特殊關卡的首領順序，舊場次保留原有排程索引。 */
export function listSpecialStageBosses(
  stage: SpecialStageDefinition, options?: { readonly arenaChallengeRules: boolean },
): readonly StageBossSpawn[] {
  const base = stage.mvp ? [...stage.minis, stage.mvp] : stage.minis;
  return options?.arenaChallengeRules && stage.arenaChallenges ? [...base, ...stage.arenaChallenges] : base;
}

/** 取得關卡的顯示名稱 key。未知的舊關卡保留原識別碼。 */
export function getStageDisplayName(stageId: string = 'prontera'): string {
  const special = SPECIAL_STAGES[stageId];
  if (special) return special.name;
  const stage = getStageById(stageId, true);
  if (stage) return stage.name;
  return stageId;
}

/** 判定指定 MVP 是否已被擊敗（納入替代 MVP 規則 mI，對應 bundle Xm） */
export function hasDefeatedMvp(mvpsDefeated: readonly string[], mvpId: string): boolean {
  if (mvpsDefeated.includes(mvpId)) return true;
  const substitutes = MVP_SUBSTITUTES[mvpId];
  return substitutes ? substitutes.some((subId) => mvpsDefeated.includes(subId)) : false;
}

/**
 * 評估單一關卡的解鎖狀態（對應 bundle Ym）。
 * - 季節關卡（season=true）與第一關無前置 MVP 門檻。
 * - 前置關卡搜尋會自動跳過季節關卡。
 * - 同時判定裝備分數（gsMin）、職業等級（jobLvMin）、劇情前置（story）與劇情限定關閉狀態（storyOnly）。
 */
export function evaluateStageUnlock(
  progress: StageUnlockProgressInput,
  stageIndex: number,
  expandedContent = false,
  legacyGearScore = false,
): StageUnlockStatus | null {
  const stages = listStages(expandedContent);
  const stage = stages[stageIndex];
  if (!stage) return null;

  const defeated = progress.mvpsDefeated ?? [];
  const clearedStages = progress.stagesCleared ?? [];

  let prevIdx = stageIndex - 1;
  while (prevIdx >= 0 && stages[prevIdx]?.season) {
    prevIdx--;
  }
  const previous = stage.prerequisiteStageId
    ? getStageById(stage.prerequisiteStageId, expandedContent)
    : stages[prevIdx];
  const needMvpStage = stage.season ? null : previous ?? null;
  const mvpOk = !needMvpStage || (hasDefeatedMvp(defeated, needMvpStage.mvp.id)
    && (!stage.requirePrerequisiteClear || clearedStages.includes(needMvpStage.id)));
  const minimum = legacyGearScore ? stage.legacyGsMin ?? stage.gsMin : stage.gsMin;
  const gsOk = progress.gearScore >= minimum ||
    (!legacyGearScore && progress.legacyStageGearAccess?.includes(stage.id)) ||
    (stage.id !== 'louyang' && !stage.requiresPromotion && Array.isArray(progress.forgeStageEligibility)
      && progress.forgeStageEligibility.includes(stage.id));
  const job = progress.promotion ?? progress.job;
  const promotionOk = !stage.requiresPromotion || (typeof job === 'string' && isJobId(job) && isSecondJob(job));
  const jobOk = !stage.jobLvMin || progress.jobLevel >= stage.jobLvMin;
  const storyOk = !stage.story || clearedStages.includes(stage.story);
  const closed = !!stage.storyOnly && (!!progress.promotion || clearedStages.includes(stage.id));

  return {
    needMvpStage,
    mvpOk,
    gsOk,
    jobOk,
    unlocked: mvpOk && gsOk && jobOk && promotionOk,
    ...(stage.requiresPromotion && { promotionOk }),
    cleared: hasDefeatedMvp(defeated, stage.mvp.id),
    storyOk,
    closed,
  };
}

/** 依關卡 ID 評估解鎖狀態 */
export function evaluateStageUnlockById(
  progress: StageUnlockProgressInput,
  stageId: string,
  expandedContent = false,
): StageUnlockStatus | null {
  const idx = getStageIndexById(stageId, expandedContent);
  return idx >= 0 ? evaluateStageUnlock(progress, idx, expandedContent) : null;
}

/** 取得關卡建議最高等級（對應 bundle Ch，預設 10） */
export function getStageMaxLevel(stageId: string): number {
  const stage = stagesWithExpansion.find((entry) => entry.id === stageId || entry.story === stageId);
  const matches = stage?.levels.match(/\d+/g);
  const last = matches ? matches[matches.length - 1] : undefined;
  return last ? Number(last) : 10;
}

/** 取得關卡階級 Tier 1..3（對應 bundle xn，預設 1） */
export function getStageTier(stageId: string): StageTier {
  const stage = stagesWithExpansion.find((entry) => entry.id === stageId || entry.story === stageId);
  return stage?.tier ?? 1;
}

/** T3 關卡的職業經驗門檻用二轉等級，其餘關卡用一轉等級。 */
export function stageJobRank(tier: StageTier): 1 | 2 {
  return tier >= 3 ? 2 : 1;
}

/** 取得該關卡若設有隱藏職業解鎖時對應的關卡定義（對應 bundle ox 的純查詢部分） */
export function findSecretJobStage(jobId: JobId): StageDefinition | null {
  return STAGES.find((stage) => stage.secret?.job === jobId) ?? null;
}

/** 產生指定角色 ID 的 stages-seen 儲存鍵名（對應 bundle BA） */
export function getStagesSeenStorageKey(charId: string): string {
  return `${STAGES_SEEN_KEY_PREFIX}${charId}`;
}

/** 驗證並去重已看過的關卡 ID 清單 */
export function normalizeSeenStages(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const validIds = new Set(stagesWithExpansion.map((stage) => stage.id));
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item === 'string' && validIds.has(item)) {
      seen.add(item);
    }
  }
  return [...seen];
}
