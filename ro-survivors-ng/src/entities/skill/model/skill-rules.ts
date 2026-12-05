import { JOB_SKILL_POOLS } from './data/skill-pools.data';
import { SKILLS } from './data/skills.data';
import type { SkillDef, SkillEffect, SkillKind, SkillTag } from './skill';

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
  return skill.tags?.includes(tag) ?? false;
}

/** 依職業 id 查詢技能池（一轉職業）。 */
export function getJobSkillPool(jobId: string): readonly string[] {
  return JOB_SKILL_POOLS.find((pool) => pool.jobId === jobId)?.skills ?? [];
}

/**
 * 效果在指定等級（rank，1 起）的數值。
 * 成長公式為 base + step × (rank - 1)，有 max 時夾到 max。
 */
export function effectValue(effect: SkillEffect, rank: number): number {
  const level = Math.max(1, Math.floor(rank));
  let value = effect.base;
  if (effect.step !== undefined) {
    value = effect.base + effect.step * (level - 1);
  }
  if (effect.max !== undefined) {
    value = Math.min(effect.max, value);
  }
  return value;
}
