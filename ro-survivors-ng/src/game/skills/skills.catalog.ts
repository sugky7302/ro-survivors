import { ADVANCED_DEFINITIONS } from './advanced-skills.catalog';
import skillCatalog from './data/skills.data.json';
import type { SkillDef } from './skills.schema';
import { SECOND_JOB_SKILLS } from './second-job-skills.catalog';

export const SKILLS = [
  ...skillCatalog.skills, ...ADVANCED_DEFINITIONS, SECOND_JOB_SKILLS.sightrasher.skill, SECOND_JOB_SKILLS.endowQuake.skill,
] as readonly SkillDef[];
