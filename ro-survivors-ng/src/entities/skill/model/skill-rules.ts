import { ACTIVE_SKILL_SPECS } from './skill-specs';
import skillCatalog from '../data/skills.data.json';
import { SkillTag, type SkillKind } from './skill';
import type { SkillDef } from './skills.schema';
import { getSkillTableMaxRank } from './skill-level-curve';

import { SECOND_JOB_SKILLS } from './second-job-skills';

export { getJobSkillPool } from './job-skill-pool';
export { effectValue, skillLevelValue } from './skill-level-curve';

const SKILLS = [
  ...skillCatalog.skills, SECOND_JOB_SKILLS.sightrasher.skill, SECOND_JOB_SKILLS.endowQuake.skill,
] as readonly SkillDef[];

/** 依內部技能 id 查詢。 */
export function getSkill(id: string): SkillDef | undefined {
  return SKILLS.find((skill) => skill.id === id);
}

/** 依類別篩選技能。 */
export function skillsByKind(kind: SkillKind): readonly SkillDef[] {
  return SKILLS.filter((skill) => skill.kind === kind);
}

/** 技能是否帶有指定標籤。 */
export function hasTag(skill: SkillDef, tag: SkillTag): boolean {
  return skill.tags.includes(tag);
}

/** 公開技能標籤的允許值。 */
const skillTags: ReadonlySet<string> = new Set(Object.values(SkillTag));

/** 取得技能的公開標籤。普通攻擊可從戰鬥規格查詢。 */
export function getSkillTags(id: string): readonly SkillTag[] {
  const skill = getSkill(id);
  if (skill) return skill.tags;
  const spec = ACTIVE_SKILL_SPECS[id];
  if (!spec) return [];
  return spec.tags.filter((tag): tag is SkillTag => skillTags.has(tag));
}

/** 取得目錄明訂上限，或成長表有資料的最高等級。 */
export function getSkillDataMaxRank(id: string): number | undefined {
  return getSkill(id)?.maxRank ?? getSkillTableMaxRank(id);
}
