import type { JobId } from '@entities/job/@x/skill';
import { ACTIVE_SKILL_SPECS } from './skill-specs';
import skillLevelData from '../data/skill-levels.data.json';
import skillPoolData from '../data/skill-pools.data.json';
import type { JobSkillPool } from './skill-pools.schema';
import skillCatalog from '../data/skills.data.json';
import { SkillTag, type SkillKind } from './skill';
import type { SkillDef, SkillEffect } from './skills.schema';
import type { SkillLevelTable } from './skill-levels.schema';

import { SECOND_JOB_SKILLS } from './second-job-skills';

const SKILLS = [
  ...skillCatalog.skills, SECOND_JOB_SKILLS.sightrasher.skill, SECOND_JOB_SKILLS.endowQuake.skill,
] as readonly SkillDef[];
const SKILL_LEVEL_TABLE: SkillLevelTable = skillLevelData.levels;

// 建置會驗證技能池 JSON。在此保留精確的 JobId 型別，執行期直接讀取資料。
const jobSkillPools = skillPoolData.pools as readonly JobSkillPool[];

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

/** 依職業 id 查詢技能池（一轉職業）。 */
export function getJobSkillPool(jobId: JobId): readonly string[] {
  return jobSkillPools.find((pool) => pool.jobId === jobId)?.skills ?? [];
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

/** 取得目錄明訂上限，或成長表有資料的最高等級。 */
export function getSkillDataMaxRank(id: string): number | undefined {
  return getSkill(id)?.maxRank ?? (Math.max(0, ...Object.values(SKILL_LEVEL_TABLE[id] ?? {}).map((column) => column.length)) || undefined);
}

/**
 * 技能在指定等級的數值（原作 cfg 的等級函式）。
 * 這個欄位不隨等級改變時回傳 undefined，呼叫端改用技能的基本規格。
 */
export function skillLevelValue(id: string, key: string, level: number): number | undefined {
  const column = SKILL_LEVEL_TABLE[id]?.[key];
  if (!column?.length) return undefined;
  const index = Math.min(column.length, Math.max(1, Math.floor(level))) - 1;
  return column[index];
}
