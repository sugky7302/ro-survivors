import { BASIC_SKILL_BATTLE_DESCRIPTIONS, BASIC_SKILL_DESCRIPTIONS, SKILL_WIKI_DESC_KEYS } from './skill-wiki-meta.catalog';
import { ACTIVE_SKILL_SPECS } from './skill-specs.catalog';
import { SKILLS } from './skills.catalog';
import { SkillTag, type SkillKind } from './skill.constants';
import type { SkillDef } from './skills.schema';
import { getSkillTableMaxRank } from './skill-level-curve.rules';

export { getJobSkillPool } from './job-skill-pool.catalog';
export { effectValue, skillLevelValue } from './skill-level-curve.rules';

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

/**
 * 取得首級說明的語言 key。
 * 戰鬥提示的普攻說明沿用戰鬥介面既有文字。
 */
export function skillTooltipDescription(skillId: string, context: 'general' | 'battle' = 'general'): string {
  if (skillId === 'atk_infused_melee') return 'skill.atkInfusedMelee.tooltipDescription';
  const basics = context === 'battle' ? BASIC_SKILL_BATTLE_DESCRIPTIONS : BASIC_SKILL_DESCRIPTIONS;
  return basics[skillId] ?? SKILL_WIKI_DESC_KEYS[skillId] ?? getSkill(skillId)?.desc ?? '';
}
