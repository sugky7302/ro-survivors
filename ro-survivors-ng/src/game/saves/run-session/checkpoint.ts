import type { RunSnapshotV1 } from './run-snapshot';
import { canCaptureRun, type RunCaptureConditions } from './snapshot-codec';

export const RunMode = {
  Expedition: 'expedition',
  Replay: 'replay',
  Training: 'training',
} as const;

/** 單局持久化權限。塔樓沿用正式局規則，播放紀錄與訓練僅存於記憶體。 */
export type RunMode = (typeof RunMode)[keyof typeof RunMode];

/** 依波次經過時間檢查自動存檔。續玩時從還原的波次時間起算。 */
export function checkpointDue(elapsedMs: number, lastCheckpoint: number): boolean {
  return elapsedMs - lastCheckpoint >= 10_000;
}

/** 判斷此局是否允許存檔。自動檢查、手動暫停與離場都使用同一份條件。 */
export function canSaveBattle(conditions: RunCaptureConditions, mode: RunMode): boolean {
  return mode === RunMode.Expedition && !(conditions.endless && !conditions.cheated) && canCaptureRun(conditions);
}

/** 劇情結算只能刪除本次續玩的快照。舊版缺少識別碼時以儲存時間及波次時間比對。 */
export function shouldConsumeSnapshot(
  story: boolean, checkpoint?: RunSnapshotV1, current?: RunSnapshotV1 | null,
): boolean {
  if (!story) return true;
  if (!checkpoint || !current || current.stage !== checkpoint.stage) return false;
  return checkpoint.runId ? current.runId === checkpoint.runId :
    current.runId === undefined && current.savedAt === checkpoint.savedAt && current.time === checkpoint.time;
}
