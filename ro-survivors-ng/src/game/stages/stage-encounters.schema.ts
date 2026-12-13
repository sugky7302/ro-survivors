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
const festival = z.strictObject({
  ballIndex: z.union([z.literal(0),z.literal(1),z.literal(2)]),
  itemId,
  nameKey: z.string().regex(/^festival\.ball\.[a-zA-Z0-9]+$/),
  cardIds: z.array(itemId).readonly(),
}).readonly();

/** 選關與百科使用的遭遇預覽。獨有怪物的名稱使用 monster 語言 key。 */
export type StageEncounterDetails = z.infer<typeof stageEncounterSchema>;

/** 對應活動轉蛋球品項、名稱與可能掉落的卡片。 */
export type FestivalBallCardSource = z.infer<typeof festival>;

/** 驗證常駐關卡遭遇與節慶球掉落。 */
export default z.strictObject({
  $schema: z.literal('./stage-encounters.schema.json'),
  $source: z.string().min(1),
  encounters: z.record(z.string().min(1), stageEncounterSchema).readonly(),
  festivalCards: z.array(festival).readonly(),
});
