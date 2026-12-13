import { z } from 'zod';
import { SkillRegKind } from './skill.constants';

const registryEntry = z.strictObject({
  id: z.string().min(1),
  kind: z.enum(['weapon', 'passive']),
  regKind: z.enum(SkillRegKind),
  bundlePos: z.number().int().nonnegative(),
  className: z.string(),
  isCustomOnFire: z.boolean(),
  conePct: z.number().optional(),
  coneDeg: z.number().optional(),
  slamRadius: z.number().optional(),
  stagger: z.number().optional(),
  zoneSlow: z.boolean().optional(),
  needEnemies: z.boolean().optional(),
  lowHpThreshold: z.number().optional(),
}).readonly();

/** 原作技能的註冊位置與專用行為參數，供提示與稽核查詢。 */
export type SkillRegistryEntry = z.infer<typeof registryEntry>;

/** 驗證以技能識別碼索引的原作註冊資料。 */
export default z.strictObject({
  $schema: z.literal('./skill-registry.schema.json'),
  $source: z.string().min(1),
  entries: z.record(z.string().min(1), registryEntry).refine(
    (entries) => Object.entries(entries).every(([id, entry]) => id === entry.id),
    '技能註冊索引必須和項目識別碼一致。',
  ).readonly(),
});
