import { z } from 'zod';

/** 驗證可在無盡之塔預先選擇的技能識別碼。 */
export default z.strictObject({
  $schema: z.literal('./tower-active-skills.schema.json'),
  $source: z.string().min(1),
  skillIds: z.array(z.string().min(1)).refine(
    (ids) => new Set(ids).size === ids.length,
    '每個技能識別碼只能登錄一次。',
  ).readonly(),
});
