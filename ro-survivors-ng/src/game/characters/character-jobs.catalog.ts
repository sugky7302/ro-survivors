import characterJobs from './data/character-jobs.data.json';
import type { CharacterJobReference } from './character-jobs.schema';

export const CHARACTER_JOB_REFERENCES = characterJobs.jobs as readonly CharacterJobReference[];
