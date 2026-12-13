import { FORGE_SHIELD_SKILLS, FORGE_SKILL_ELEMENTS } from './forge.catalog';
import { ForgeAffixKind } from './forge.constants';
import { ForgeSkillEffectKind } from './forge-skill-effect';

/** 測試盾牌可抽到的條件詞條，依品質分流。 */
export const FORGE_SHIELD_EFFECTS = [
  ...FORGE_SHIELD_SKILLS.map((skill) => ({ stat: 'skill' as const, skill, kind: ForgeAffixKind.Skill })),
  ...FORGE_SKILL_ELEMENTS.map((skill) => ({ stat: ForgeSkillEffectKind.Element, skill, kind: ForgeAffixKind.Element })),
  { stat: ForgeSkillEffectKind.Summon, kind: ForgeAffixKind.Summon },
  { stat: ForgeSkillEffectKind.Healing, kind: ForgeAffixKind.Healing },
] as const;
