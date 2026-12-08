import jobData from '../data/jobs.data.json';
import { JobId } from './job';
import type { JobDef } from './jobs.schema';

const JOBS = jobData.jobs as readonly JobDef[];

/** 已登錄的職業識別碼。 */
const knownJobIds: ReadonlySet<string> = new Set(Object.values(JobId));

/** 驗證路由或儲存資料提供的職業名稱。 */
export function isJobId(value: string): value is JobId {
  return knownJobIds.has(value);
}

/** 依 id 查詢職業。 */
export function getJob(id: JobId): JobDef | undefined {
  return JOBS.find((job) => job.id === id);
}

/** 是否為二轉職業。 */
export function isSecondJob(id: JobId): boolean {
  return getJob(id)?.rank === 2;
}

/** 回傳二轉的一轉來源；一轉回傳 undefined。 */
export function getBaseJob(id: JobId): JobId | undefined {
  return getJob(id)?.base;
}

/** 回傳某個一轉的全部二轉職業。 */
export function getSecondJobs(baseId: JobId): readonly JobDef[] {
  return JOBS.filter((job) => job.base === baseId);
}

/** 回傳全部一轉職業。 */
export function getFirstJobs(): readonly JobDef[] {
  return JOBS.filter((job) => job.rank === 1);
}

/** 回傳職業的起始武器技能 id。 */
export function getStartSkill(id: JobId): string | undefined {
  return getJob(id)?.start;
}

/** 取得職業的語言 key。職業只有通用名稱時，女性名稱沿用該名稱。 */
export function jobTranslationKey(
  job: JobDef,
  field: 'name' | 'femaleName' | 'description' = 'name',
): string {
  switch (field) {
    case 'description': return job.descKey;
    case 'femaleName': return job.femaleNameKey ?? job.nameKey;
    case 'name': return job.nameKey;
  }
}
