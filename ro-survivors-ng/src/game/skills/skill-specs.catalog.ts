import { ADVANCED_SPECS } from './advanced-skills.catalog';
import source from './data/skill-specs.data.json';
import { SECOND_JOB_SKILLS } from './second-job-skills.catalog';
import type { ActiveSkillSpec, PassiveSkillSpec } from './skill-specs.schema';

export type { ActiveSkillArchetype, ActiveSkillSpec, PassiveSkillSpec, SkillEffectParam, SkillHitFlags } from './skill-specs.schema';

/** 技能程式的原版識別碼只由基礎規格提供，避免額外收錄二轉技能。 */
export const BASE_ACTIVE_SKILL_SPECS = source.active;

/** 依識別碼查找主動技能的數值與多層文字 key。 */
export const ACTIVE_SKILL_SPECS: Readonly<Record<string, ActiveSkillSpec>> = {
  ...ADVANCED_SPECS,
  ...(BASE_ACTIVE_SKILL_SPECS as unknown as Readonly<Record<string, ActiveSkillSpec>>),
  [SECOND_JOB_SKILLS.sightrasher.spec.id]: SECOND_JOB_SKILLS.sightrasher.spec as ActiveSkillSpec,
  [SECOND_JOB_SKILLS.endowQuake.spec.id]: SECOND_JOB_SKILLS.endowQuake.spec as ActiveSkillSpec,
  [SECOND_JOB_SKILLS.psiMantle.spec.id]: SECOND_JOB_SKILLS.psiMantle.spec as ActiveSkillSpec,
};

/** 原作被動技能規格，依內部識別碼查找屬性成長。 */
export const PASSIVE_SKILL_SPECS = source.passive as Readonly<Record<string, PassiveSkillSpec>>;
