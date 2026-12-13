import { z } from 'zod';
import { PetSignatureKind } from './pet-signature.constants';
import { petIdSchema } from './pet-catalog.schema';

const label = z.string().regex(/^[a-z][a-zA-Z0-9]*(?:\.[a-zA-Z0-9]+)+$/);
const signature = z.strictObject({
  name: label, icon: z.string().min(1), kind: z.enum(PetSignatureKind), value: z.number(),
  growth: z.number(), cooldown: z.number().positive(), duration: z.number().positive().optional(),
  element: z.string().min(1).optional(),
}).readonly();

/** 專屬技能的基礎值、成長及冷卻時間。 */
export type PetSignatureDefinition = z.infer<typeof signature>;

/** 驗證各寵物專屬技能的基礎值、成長與冷卻。 */
export default z.strictObject({
  $schema: z.literal('./pet-training.schema.json'),
  $source: z.string().min(1),
  catalog: z.strictObject({
    PET_SIGNATURES: z.record(petIdSchema, signature).readonly(),
  }).readonly(),
});
