import jobData from './data/jobs.data.json';
import type { JobDef } from './jobs.schema';

export const JOBS = jobData.jobs as readonly JobDef[];

/** 卡片、裝備和舊寶石評分共用職業資料的成長類型。 */
export const JOB_SCALING_BY_ID: Readonly<Record<string, JobDef['scaling']>> =
  Object.freeze(Object.fromEntries(JOBS.map(job => [job.id, job.scaling])));
