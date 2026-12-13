import { z } from 'zod';
import { SkillTag, SkillType, SkillUpgradeAspect } from './skill.constants';

const skillKey = z.string().regex(/^skill(?:\.[a-zA-Z0-9]+)+$/);
const descriptionKeys = z.record(z.string().min(1), skillKey).readonly();
const skillTypeMeta = z.strictObject({
  type: z.enum(SkillType),
  labelKey: skillKey,
  aspects: z.array(z.enum(SkillUpgradeAspect)).readonly(),
}).readonly();
const targetInfo = z.union([
  z.literal('area'),
  z.literal('pierce'),
  z.strictObject({
    n: z.number().int().nonnegative(),
    grows: z.boolean(),
    cardMax: z.number().int().nonnegative(),
  }).readonly(),
]);

/** 百科與技能提示使用的技能類型及可強化面向。 */
export type SkillTypeWikiMeta = z.infer<typeof skillTypeMeta>;

/** 百科中的目標數規則。固定範圍和貫穿以識別名稱表示。 */
export type SkillWikiTargetInfo = z.infer<typeof targetInfo>;

/** 驗證百科、戰鬥提示及一般提示共用的技能後設資料。 */
export default z.strictObject({
  $schema: z.literal('./skill-wiki-meta.schema.json'),
  $source: z.string().min(1),
  types: z.array(skillTypeMeta).min(1).readonly(),
  tagLabelKeys: z.record(z.enum(SkillTag), skillKey).readonly(),
  descriptions: descriptionKeys,
  basicDescriptions: descriptionKeys,
  basicBattleDescriptions: descriptionKeys,
  targets: z.record(z.string().min(1), targetInfo).readonly(),
});
