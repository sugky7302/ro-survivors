import { z } from 'zod';

const attack = z.strictObject({
  nameKey: z.string().regex(/^battle\.deepTide\.[a-zA-Z]+$/),
  cooldownSec: z.number().positive(),
  range: z.number().positive(),
  windupMs: z.number().int().positive(),
  damage: z.number().positive(),
}).readonly();

/** 驗證深潮裂口各招式的施放門檻、冷卻和試作傷害倍率。 */
export default z.strictObject({
  $schema: z.literal('./deep-tide-attacks.schema.json'),
  $source: z.string().min(1),
  charge: attack,
  lance: attack,
  sweep: attack,
  rings: attack,
  lanes: attack,
  doubleRing: attack,
  pillars: attack,
});
