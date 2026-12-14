import { z } from 'zod';

const itemId = z.number().int().positive();
const monsterPreview = z.strictObject({
  name: z.string().regex(/^monster\.[a-zA-Z0-9]+\.name$/),
  level: z.number().positive(),
  hp: z.number().positive(),
  damage: z.number().nonnegative(),
  exp: z.number().nonnegative(),
  sprite: z.string().min(1).optional(),
}).readonly();

/** 驗證遭遇預覽的掉落、共用怪物別名與獨有怪物數值。 */
export const stageEncounterSchema = z.strictObject({
  gear: z.array(itemId).readonly(),
  card: itemId.optional(),
  monsterAlias: z.string().min(1).optional(),
  monster: monsterPreview.optional(),
}).readonly();
const recipe = z.strictObject({
  price: z.int().positive(),
  nameKey: z.string().regex(/^festival\.fragment\.[a-zA-Z0-9]+$/),
}).readonly();

/** 選關與百科使用的遭遇預覽。獨有怪物的名稱使用 monster 語言 key。 */
export type StageEncounterDetails = z.infer<typeof stageEncounterSchema>;

/** 驗證常駐關卡遭遇與三種洛陽碎片兌換條件。 */
export default z.strictObject({
  $schema: z.literal('./stage-encounters.schema.json'),
  $source: z.string().min(1),
  encounters: z.record(z.string().min(1), stageEncounterSchema).readonly(),
  festivalRecipes: z.array(recipe).length(3).readonly(),
});
