import { JobId } from '@entities/job/@x/skill';
import { z } from 'zod';

const jobSkillPoolSchema = z.strictObject({
  jobId: z.enum(JobId),
  skills: z.array(z.string().regex(/^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/)).min(1).readonly(),
}).readonly();

/** 列出同一職業的技能 ID，順序用於選卡與技能檢視。 */
export type JobSkillPool = z.infer<typeof jobSkillPoolSchema>;

export default z.strictObject({
  $schema: z.literal('./skill-pools.schema.json'),
  $source: z.string().min(1),
  pools: z.array(jobSkillPoolSchema).min(1)
    .refine((rows) => new Set(rows.map(({ jobId }) => jobId)).size === rows.length, '職業的技能池只能定義一次。'),
});
