import { z } from 'zod';
import { GearSlotKind, WeaponType } from '../items/item-identifiers';

const label = z.string().regex(/^[a-z][a-zA-Z0-9]*(?:\.[a-zA-Z0-9]+)+$/);
const numbers = z.array(z.number()).readonly();
const numericRecord = z.record(z.string().min(1), z.number()).readonly();
const oreId = z.enum({ Phracon: 1010, Emveretarcon: 1011, Oridecon: 984, Elunium: 985, EnrichedOridecon: 7620, EnrichedElunium: 7619 } as const);
const ore = z.strictObject({
  id: oreId, key: z.enum(['phracon','emveretarcon','oridecon','elunium','enrichedOridecon','enrichedElunium']),
  name: label, price: z.number().nonnegative().nullable(), description: label,
}).readonly();

/** 精煉礦石及商店費用。 */
export type RefineOreDefinition = z.infer<typeof ore>;

/** 驗證精煉礦石、機率表及基礎數值常數。 */
export default z.strictObject({
  $schema: z.literal('./refine.schema.json'),
  $source: z.string().min(1),
  catalog: z.strictObject({
    MAX_REFINE_LEVEL: z.number().int().positive(),
    REFINE_SUCCESS_RATES: numbers,
    SAFE_REFINE_LEVEL: z.number().int().nonnegative(),
    REFINE_STAT_STEPS: numbers,
    REFINE_ORE_IDS: z.strictObject({
      phracon: z.literal(1010), emveretarcon: z.literal(1011), oridecon: z.literal(984),
      elunium: z.literal(985), enrichedOridecon: z.literal(7620), enrichedElunium: z.literal(7619),
    }).readonly(),
    REFINE_ORE_PRICES: numericRecord,
    REFINE_ORES: z.array(ore).readonly(),
    WEAPON_TYPE_POWER_WEIGHTS: z.partialRecord(z.enum(WeaponType), z.number()).readonly(),
    MAGIC_WEAPON_TYPES: z.array(z.enum(WeaponType)).readonly(),
    MAGIC_WEAPON_ATK_RATIO: z.number(),
    SLOT_BASE_DEF: z.partialRecord(z.enum(GearSlotKind), z.number()).readonly(),
    DEF_FORMULA_CONSTANT: z.number().positive(),
  }).readonly(),
});
