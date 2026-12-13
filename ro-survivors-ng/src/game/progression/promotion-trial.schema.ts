import { z } from 'zod';

/** 驗證轉職試煉所用的一份普通材料和後備底材。 */
export default z.strictObject({
  $schema: z.literal('./promotion-trial.schema.json'),
  $source: z.string().min(1),
  materialId: z.number().int().positive(),
  fallbackGearId: z.number().int().positive(),
});
