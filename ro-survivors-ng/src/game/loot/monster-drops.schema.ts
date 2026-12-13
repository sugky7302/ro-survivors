import { z } from 'zod';

const id = z.string().min(1);
const itemId = z.number().int().positive();
const gearDrop = z.strictObject({
  id: itemId,
  rate: z.number().nonnegative(),
}).readonly();

/** 怪物可掉落的裝備與掉落率。 */
export type MonsterGearDropEntry = z.infer<typeof gearDrop>;

/** 驗證怪物共用來源、基礎掉落與依單局版本追加的裝備。 */
export default z.strictObject({
  $schema: z.literal('./monster-drops.schema.json'),
  $source: z.string().min(1),
  dropAliases: z.record(id, id).readonly(),
  gearDrops: z.record(id, z.array(gearDrop).readonly()).readonly(),
  cardDrops: z.record(id, itemId).readonly(),
  standaloneWeaponDrops: z.record(id, z.array(gearDrop).readonly()).readonly(),
});
