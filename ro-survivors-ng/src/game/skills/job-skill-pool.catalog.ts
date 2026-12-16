import { getBaseJob } from '../jobs/jobs.rules';
import type { JobId } from '../jobs';
import skillPoolData from './data/skill-pools.data.json';
import type { JobSkillPool } from './skill-pools.schema';

// 建置會驗證技能池 JSON。在此保留精確的 JobId 型別，執行期直接讀取資料。
const jobSkillPools = skillPoolData.pools as readonly JobSkillPool[];

/** 依職業 id 查詢技能池（一轉職業）。 */
export function getJobSkillPool(jobId: JobId): readonly string[] {
  return jobSkillPools.find((pool) => pool.jobId === jobId)?.skills ?? [];
}

/** 依一轉技能池決定新局是否記錄預警反擊版本。轉職後沿用原技能池。 */
export function hasCounterKick(job: JobId): boolean {
  return getJobSkillPool(getBaseJob(job) ?? job).includes('counter_kick');
}
