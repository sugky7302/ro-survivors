import jobData from './data/jobs.data.json';
import type { JobDef } from './jobs.schema';

export const JOBS = jobData.jobs as readonly JobDef[];
