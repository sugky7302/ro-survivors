/**
 * 關卡解鎖與查詢純規則函式。
 * 來源對齊：main-B5fPZH1M.js (Xm, Ym, Ch, xn, Th, BA)
 * 不直接存取 localStorage，僅提供儲存鍵值產生與純陣列正規化。
 */

import {
  MVP_SUBSTITUTES,
  SPECIAL_STAGES,
  STAGES,
  STAGES_SEEN_KEY_PREFIX,
} from './data/stages.data';
import type {
  SpecialStageDefinition,
  StageDefinition,
  StageTier,
  StageUnlockProgressInput,
  StageUnlockStatus,
} from './types';

/** 依關卡 ID 查詢一般／季節關卡定義 */
export function getStageById(stageId: string): StageDefinition | undefined {
  return STAGES.find((stage) => stage.id === stageId);
}

/** 依關卡 ID 查詢索引位置（找不到回傳 -1） */
export function getStageIndexById(stageId: string): number {
  return STAGES.findIndex((stage) => stage.id === stageId);
}

/** 依 ID 查詢劇情或特殊模式關卡（sunken_story / endless / mvp_arena） */
export function getSpecialStageById(stageId: string): SpecialStageDefinition | undefined {
  return SPECIAL_STAGES[stageId];
}

/** 取得任意關卡（含主線、劇情、無盡塔、競技場）的顯示名稱（對應 bundle Th） */
export function getStageDisplayName(stageId: string = 'prontera'): string {
  const special = SPECIAL_STAGES[stageId];
  if (special) return special.name;
  const stage = STAGES.find((entry) => entry.id === stageId);
  if (stage) return stage.name;
  const byStory = STAGES.find((entry) => entry.story === stageId);
  if (byStory) return `${byStory.name}（劇情）`;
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
): StageUnlockStatus | null {
  const stage = STAGES[stageIndex];
  if (!stage) return null;

  const defeated = progress.mvpsDefeated ?? [];
  const clearedStages = progress.stagesCleared ?? [];

  let prevIdx = stageIndex - 1;
  while (prevIdx >= 0 && STAGES[prevIdx]?.season) {
    prevIdx--;
  }
  const needMvpStage = stage.season || prevIdx < 0 ? null : (STAGES[prevIdx] ?? null);
  const mvpOk = !needMvpStage || hasDefeatedMvp(defeated, needMvpStage.mvp.id);
  const gsOk = progress.gearScore >= stage.gsMin;
  const jobOk = !stage.jobLvMin || progress.jobLevel >= stage.jobLvMin;
  const storyOk = !stage.story || clearedStages.includes(stage.story);
  const closed = !!stage.storyOnly && (!!progress.promotion || clearedStages.includes(stage.id));

  return {
    needMvpStage,
    mvpOk,
    gsOk,
    jobOk,
    unlocked: mvpOk && gsOk && jobOk,
    cleared: hasDefeatedMvp(defeated, stage.mvp.id),
    storyOk,
    closed,
  };
}

/** 依關卡 ID 評估解鎖狀態 */
export function evaluateStageUnlockById(
  progress: StageUnlockProgressInput,
  stageId: string,
): StageUnlockStatus | null {
  const idx = getStageIndexById(stageId);
  return idx >= 0 ? evaluateStageUnlock(progress, idx) : null;
}

/** 取得關卡建議最高等級（對應 bundle Ch，預設 10） */
export function getStageMaxLevel(stageId: string): number {
  const stage = STAGES.find((entry) => entry.id === stageId || entry.story === stageId);
  const matches = stage?.levels.match(/\d+/g);
  const last = matches ? matches[matches.length - 1] : undefined;
  return last ? Number(last) : 10;
}

/** 取得關卡階級 Tier 1..3（對應 bundle xn，預設 1） */
export function getStageTier(stageId: string): StageTier {
  const stage = STAGES.find((entry) => entry.id === stageId || entry.story === stageId);
  return stage?.tier ?? 1;
}

/** 取得該關卡若設有隱藏職業解鎖時對應的關卡定義（對應 bundle ox 的純查詢部分） */
export function findSecretJobStage(jobId: string): StageDefinition | null {
  return STAGES.find((stage) => stage.secret?.job === jobId) ?? null;
}

/** 產生指定角色 ID 的 stages-seen 儲存鍵名（對應 bundle BA） */
export function getStagesSeenStorageKey(charId: string): string {
  return `${STAGES_SEEN_KEY_PREFIX}${charId}`;
}

/** 驗證並去重已看過的關卡 ID 清單 */
export function normalizeSeenStages(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const validIds = new Set(STAGES.map((stage) => stage.id));
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item === 'string' && validIds.has(item)) {
      seen.add(item);
    }
  }
  return [...seen];
}
