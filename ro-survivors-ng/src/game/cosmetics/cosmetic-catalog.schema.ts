import { WeaponType } from '../items/item-identifiers';
import { z } from 'zod';
import { COSMETIC_SLOTS } from './cosmetics.constants';

const label = z.string().regex(/^[a-z][a-zA-Z0-9]*(?:\.[a-zA-Z0-9]+)+$/);
const slot = z.enum(COSMETIC_SLOTS);
const ids = z.array(z.string().min(1)).readonly();
const cosmetic = z.strictObject({
  id: z.number().int().positive(), slot, nameKey: label,
  covers: z.array(slot).readonly().optional(), kills: ids.optional(), drop: ids.optional(),
  ball: z.number().int().nonnegative().optional(), tower: z.number().int().positive().optional(),
  wtype: z.enum(WeaponType).optional(),
}).readonly();

/** 外觀目錄及掉落、解鎖與穿戴條件。 */
export type CosmeticDefinition = z.infer<typeof cosmetic>;

/** 驗證外觀名稱、穿戴部位與解鎖來源。 */
export default z.strictObject({
  $schema: z.literal('./cosmetic-catalog.schema.json'),
  $source: z.string().min(1),
  catalog: z.strictObject({
    COSMETIC_DEFINITIONS: z.array(cosmetic).readonly(),
  }).readonly(),
});
