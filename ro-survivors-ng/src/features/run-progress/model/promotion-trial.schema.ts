import { z } from 'zod';

/** 驗證轉職試煉所用的一份普通材料和一件練習底材。 */
export default z.strictObject({
  $schema: z.literal('./promotion-trial.schema.json'),
  $source: z.string().min(1),
  materialId: z.number().int().positive(),
  gearId: z.number().int().positive(),
});
