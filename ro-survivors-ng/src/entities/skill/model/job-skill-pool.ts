import type { JobId } from '@entities/job/@x/skill';
import skillPoolData from '../data/skill-pools.data.json';
import type { JobSkillPool } from './skill-pools.schema';

// 建置會驗證技能池 JSON。在此保留精確的 JobId 型別，執行期直接讀取資料。
const jobSkillPools = skillPoolData.pools as readonly JobSkillPool[];

/** 依職業 id 查詢技能池（一轉職業）。 */
export function getJobSkillPool(jobId: JobId): readonly string[] {
  return jobSkillPools.find((pool) => pool.jobId === jobId)?.skills ?? [];
}
