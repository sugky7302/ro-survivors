import { z } from 'zod';
import { JobId } from '@entities/job/@x/talent';

const talentJobMeta = z.strictObject({
  id: z.enum(JobId),
  rank: z.union([z.literal(1), z.literal(2)]),
  base: z.enum(JobId).optional(),
}).readonly();
const talentBranch = z.strictObject({
  index: z.union([z.literal(0), z.literal(1), z.literal(2)]),
  nameKey: z.string().regex(/^talent\.[a-zA-Z0-9]+\.name$/),
  descKey: z.string().regex(/^talent\.[a-zA-Z0-9]+\.description$/).optional(),
  color: z.string().min(1).optional(),
  icon: z.string().min(1).optional(),
}).readonly();

/** 職業天賦預算所需的階級和一轉血統。 */
export type TalentJobMeta = z.infer<typeof talentJobMeta>;

/** 天賦樹的一條分支。索引用於配點，顯示文字由語言 key 取得。 */
export type TalentBranchDefinition = z.infer<typeof talentBranch>;

/** 驗證天賦樹的通用規則與每個職業的三條分支。 */
export default z.strictObject({
  $schema: z.literal('./talent-branches.schema.json'),
  $source: z.string().min(1),
  pointsPerRow: z.number().int().positive(),
  minColumns: z.number().int().positive(),
  rankPointCaps: z.record(z.string().regex(/^[1-9][0-9]*$/), z.number().int().positive()).readonly(),
  specResetKafraCost: z.number().int().nonnegative(),
  jobMeta: z.record(z.enum(JobId), talentJobMeta).readonly(),
  branches: z.record(z.enum(JobId), z.array(talentBranch).length(3).refine(
    (branches) => branches.every((branch, index) => branch.index === index),
    '同一職業的三條分支須按索引排序。',
  ).readonly()).readonly(),
});
