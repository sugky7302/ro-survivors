import { z } from 'zod';
import { SkillCastMode, SkillKind, SkillTag, SkillType } from './skill.constants';

const skillCast = z.strictObject({
  mode: z.enum(SkillCastMode),
  element: z.string().min(1),
}).readonly();
const skillEffect = z.strictObject({
  key: z.string().min(1),
  label: z.string().regex(/^skill\.effectLabel\.[a-zA-Z0-9]+$/),
  base: z.number(),
  step: z.number().optional(),
  max: z.number().optional(),
  fmt: z.enum(['s', 'pct', 'n']),
}).readonly();

/** 共用原作與擴充技能的目錄格式。 */
export const skillDefinition = z.strictObject({
  id: z.string().min(1),
  name: z.string().regex(/^skill\.[a-zA-Z0-9]+\.name$/),
  originalNameKey: z.string().regex(/^skill\.[a-zA-Z0-9]+\.originalName$/),
  icon: z.string().min(1),
  kind: z.enum(SkillKind),
  cd: z.number().nonnegative().optional(),
  type: z.enum(SkillType).optional(),
  tags: z.array(z.enum(SkillTag)).readonly(),
  cast: skillCast.optional(),
  effects: z.array(skillEffect).readonly().optional(),
  maxRank: z.number().int().positive().optional(),
  desc: z.string().regex(/^skill\.[a-zA-Z0-9]+\.tooltipDescription$/).optional(),
}).readonly();

/** 技能目錄的唯讀定義。名稱、原名及說明欄位由語系檔解析。 */
export type SkillDef = z.infer<typeof skillDefinition>;

/** 施法的目標範圍及元素，供技能提示及數值計算使用。 */
export type SkillCast = z.infer<typeof skillCast>;

/** 效果的成長與顯示格式。使用語言 key 查詢標籤。 */
export type SkillEffect = z.infer<typeof skillEffect>;

/** 驗證技能目錄。陣列順序供各技能類別的查詢沿用。 */
export default z.strictObject({
  $schema: z.literal('./skills.schema.json'),
  $source: z.string().min(1),
  skills: z.array(skillDefinition).min(1).refine(
    (skills) => new Set(skills.map(({ id }) => id)).size === skills.length,
    '技能識別碼在同一目錄中只能出現一次。',
  ).readonly(),
});
