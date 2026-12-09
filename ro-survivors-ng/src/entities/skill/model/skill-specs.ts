import source from '../data/skill-specs.data.json';
import { SECOND_JOB_SKILLS } from './second-job-skills';
import type { ActiveSkillSpec, PassiveSkillSpec } from './skill-specs.schema';

export type { ActiveSkillArchetype, ActiveSkillSpec, PassiveSkillSpec, SkillEffectParam, SkillHitFlags } from './skill-specs.schema';

/** 依識別碼查找主動技能的數值與多層文字 key。 */
export const ACTIVE_SKILL_SPECS: Readonly<Record<string, ActiveSkillSpec>> = {
  ...(source.active as unknown as Readonly<Record<string, ActiveSkillSpec>>),
  [SECOND_JOB_SKILLS.sightrasher.spec.id]: SECOND_JOB_SKILLS.sightrasher.spec as ActiveSkillSpec,
  [SECOND_JOB_SKILLS.endowQuake.spec.id]: SECOND_JOB_SKILLS.endowQuake.spec as ActiveSkillSpec,
};

/** 原作被動技能規格，依內部識別碼查找屬性成長。 */
export const PASSIVE_SKILL_SPECS = source.passive as Readonly<Record<string, PassiveSkillSpec>>;
