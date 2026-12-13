import wiki from './data/skill-wiki-meta.data.json';
import { SECOND_JOB_SKILLS } from './second-job-skills.catalog';
import type { SkillTag } from './skill.constants';
import type { SkillTypeWikiMeta, SkillWikiTargetInfo } from './skill-wiki-meta.schema';

/** 技能類型與升級卡可強化的數值。 */
export const SKILL_TYPE_WIKI_META = wiki.types as readonly SkillTypeWikiMeta[];

/** 以技能標籤取得提示中的語言 key。 */
export const SKILL_TAG_LABEL_KEYS: Readonly<Record<SkillTag, string>> = wiki.tagLabelKeys;

/** 依技能識別碼取得首級說明的語言 key。 */
export const SKILL_WIKI_DESC_KEYS: Readonly<Record<string, string>> = wiki.descriptions;

/** 確認百科顯示的目標數與成長型態。 */
export const SKILL_WIKI_TARGET_INFO = {
  ...wiki.targets,
  [SECOND_JOB_SKILLS.sightrasher.skill.id]: 'area',
} as Readonly<Partial<Record<string, SkillWikiTargetInfo>>>;

/** 一般提示採用的普攻說明語言 key。 */
export const BASIC_SKILL_DESCRIPTIONS: Readonly<Record<string, string>> = wiki.basicDescriptions;

/** 戰鬥提示沿用的普攻說明語言 key。 */
export const BASIC_SKILL_BATTLE_DESCRIPTIONS: Readonly<Record<string, string>> = wiki.basicBattleDescriptions;
