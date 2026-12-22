import type { BlacksmithRefineOutcome, BlacksmithRefinePreview } from '@game/equipment';
import { getSafeRefineLevel } from '@game/equipment';

/** 兩次連續精煉之間的毫秒數，讓玩家能看到每次結果並按下停止。 */
export const BATCH_REFINE_DELAY_MS = 320;

/** 連續精煉中單次嘗試的結果。 */
export interface BatchRefineEntry {
  readonly attempt: number;
  readonly from: number;
  readonly to: number;
  readonly success: boolean;
}

/** 一輪連續精煉累計的結果與花費。礦石依編號分開累計。 */
export interface BatchRefineReport {
  readonly entries: readonly BatchRefineEntry[];
  readonly kafra: number;
  readonly ores: Readonly<Record<number, number>>;
}

export const EMPTY_BATCH_REPORT: BatchRefineReport = { entries: [], kafra: 0, ores: {} };

/** 列出目前等級之上可選的目標等級。 */
export function refineTargets(current: number, max: number): number[] {
  return Array.from({ length: Math.max(0, max - current) }, (_, index) => current + index + 1);
}

/**
 * 回傳預設目標。低於安全值時以安全值為目標；達到安全值後回傳 null，
 * 由玩家自行選擇，避免換裝備後沿用高目標而多花資源。
 */
export function defaultRefineTarget(current: number, max: number): number | null {
  const safe = Math.min(getSafeRefineLevel(), max);
  return current < safe ? safe : null;
}

/** 將一次已提交的精煉加入累計。只接受 `attempted` 的結果。 */
export function addRefineStep(
  report: BatchRefineReport,
  outcome: Pick<BlacksmithRefineOutcome, 'success' | 'previousRefine' | 'newRefine'>,
  cost: Pick<BlacksmithRefinePreview, 'kafra' | 'ore' | 'oreCount'>,
): BatchRefineReport {
  return {
    entries: [...report.entries, {
      attempt: report.entries.length + 1,
      from: outcome.previousRefine,
      to: outcome.newRefine,
      success: outcome.success,
    }],
    kafra: report.kafra + cost.kafra,
    ores: { ...report.ores, [cost.ore]: (report.ores[cost.ore] ?? 0) + cost.oreCount },
  };
}
