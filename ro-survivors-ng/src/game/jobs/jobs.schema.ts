import { z } from 'zod';
import { CastAction, JobId, JobScaling } from './job.constants';

const jobTierSchema = z.enum(['first', 'extended']);
const jobSchema = z.strictObject({
  id: z.enum(JobId),
  nameKey: z.string().regex(/^job\.[a-zA-Z0-9]+\.name$/),
  descKey: z.string().regex(/^job\.[a-zA-Z0-9]+\.description$/),
  femaleNameKey: z.string().regex(/^job\.[a-zA-Z0-9]+\.femaleName$/).optional(),
  statWindowNameKey: z.string().regex(/^job\.[a-zA-Z0-9]+\.statWindowName$/),
  hp: z.number().positive(),
  speed: z.number().positive(),
  armor: z.number().nonnegative(),
  start: z.string().min(1),
  castAction: z.enum(CastAction),
  tier: jobTierSchema,
  scaling: z.enum(JobScaling),
  rank: z.union([z.literal(1), z.literal(2)]),
  base: z.enum(JobId).optional(),
  mount: z.string().min(1).optional(),
}).readonly();

/** 職業的同步查表資料。名稱及介紹欄位保存供顯示端查詢的語言 key。 */
export type JobDef = z.infer<typeof jobSchema>;

/** 區分一般一轉與擴充一轉的職業分類。 */
export type JobTier = z.infer<typeof jobTierSchema>;

/** 驗證職業目錄，包含既有的選職順序。 */
export default z.strictObject({
  $schema: z.literal('./jobs.schema.json'),
  $source: z.string().min(1),
  jobs: z.array(jobSchema).min(1).refine(
    (jobs) => new Set(jobs.map(({ id }) => id)).size === Object.keys(JobId).length
      && jobs.length === Object.keys(JobId).length,
    '每個職業識別碼須在目錄中出現一次。',
  ).readonly(),
});
