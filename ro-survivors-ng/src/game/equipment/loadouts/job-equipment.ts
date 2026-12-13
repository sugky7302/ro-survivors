import { getEquipmentById } from '../equipment.rules';
import type { JobId } from '../../jobs/job.constants';
import { getJobLineage } from '../../talents/talent.rules';

/** 檢查指定職業（含一轉血統）是否可穿戴該裝備 */
export function canJobEquipItem(jobId: JobId, itemId: number): boolean {
  const def = getEquipmentById(itemId);
  if (!def) return false;
  if (!def.jobs || def.jobs.length === 0) return true;
  const lineage = getJobLineage(jobId);
  return lineage.some((j) => def.jobs!.includes(j));
}
