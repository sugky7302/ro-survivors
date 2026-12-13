import { z } from 'zod';

const skillLevelTable = z.record(z.string().min(1),
  z.record(z.string().min(1), z.array(z.number()).min(2).readonly()).readonly(),
).readonly();

/** 各技能會隨等級改變的數值。每欄由第一級起按等級遞增索引。 */
export type SkillLevelTable = z.infer<typeof skillLevelTable>;

/** 驗證由原作擷取的技能成長表。 */
export default z.strictObject({
  $schema: z.literal('./skill-levels.schema.json'),
  $source: z.string().min(1),
  levels: skillLevelTable,
});
