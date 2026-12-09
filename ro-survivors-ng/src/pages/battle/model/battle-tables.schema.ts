import { z } from 'zod';

const id = z.string().min(1);
const itemId = z.number().int().positive();
const gearDrop = z.strictObject({
  id: itemId,
  rate: z.number().nonnegative(),
}).readonly();
const statRatio = z.strictObject({
  key: id,
  ratio: z.number(),
}).readonly();
const runItem = z.strictObject({
  id,
  slot: z.enum(['potion', 'elixir', 'blessing', 'dish', 'deity']),
  name: z.string().regex(/^battle(?:\.[a-zA-Z0-9]+)+$/),
  icon: itemId,
  range: z.tuple([z.number(), z.number()]).readonly(),
  unit: z.boolean(),
  curve: id.optional(),
  late: z.boolean().optional(),
  effects: z.array(statRatio).readonly(),
}).readonly();

/** 怪物可掉落的裝備與掉落率。 */
export type MonsterGearDropEntry = z.infer<typeof gearDrop>;

/** 局內道具取得時套用的屬性及倍率。 */
export type RunItemStatRatio = z.infer<typeof statRatio>;

/** 戰鬥內部使用的道具槽位、效果與數值區間。 */
export type RunItemSpec = z.infer<typeof runItem>;

/** 驗證怪物掉落與局內道具規格。 */
export default z.strictObject({
  $schema: z.literal('./battle-tables.schema.json'),
  $source: z.string().min(1),
  dropAliases: z.record(id, id).readonly(),
  gearDrops: z.record(id, z.array(gearDrop).readonly()).readonly(),
  cardDrops: z.record(id, itemId).readonly(),
  runItems: z.record(id, runItem).readonly(),
});
