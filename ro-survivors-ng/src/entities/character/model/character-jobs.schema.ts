import { z } from 'zod';
import { JobId } from '@entities/job/@x/character';

const characterJobSchema = z.strictObject({
  id: z.enum(JobId),
  base: z.enum(JobId).optional(),
  tier: z.enum(['first', 'extended']),
  rank: z.union([z.literal(1), z.literal(2)]),
  scaling: z.enum(['melee', 'ranged', 'magic']),
  starterItemIds: z.array(z.number().int().positive()).readonly(),
}).readonly();

/** 角色建檔與存檔驗證使用的職業、血統及初始裝備資料。 */
export type CharacterJobReference = z.infer<typeof characterJobSchema>;

/** 驗證角色資料使用的職業目錄，保留初始裝備的排列順序。 */
export default z.strictObject({
  $schema: z.literal('./character-jobs.schema.json'),
  $source: z.string().min(1),
  jobs: z.array(characterJobSchema).min(1).readonly(),
});
