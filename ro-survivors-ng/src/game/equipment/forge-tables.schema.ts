import { z } from 'zod';
import { PrimaryAffixStat, SecondaryAffixStat } from '../items/item-identifiers';

const oreId = z.literal([1010, 1011, 984, 985, 7620, 7619]);
const refineLevel = z.number().int().positive();
const forgeStep = z.strictObject({
  chance: z.number().min(0).max(100),
  ores: z.tuple([oreId, oreId]).readonly(),
  count: z.number().int().positive(),
  zeny: z.number().int().nonnegative(),
  multiplier: z.number().positive(),
}).readonly();

/** 一次精煉所需資源和達成後的基礎攻防倍率。 */
export type ForgeStep = z.infer<typeof forgeStep>;

const range = z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative()]).readonly();
const bands = z.tuple([range, range, range, range]).readonly();

/** 驗證方案 C 的精煉與試行圓盾資料。 */
const forgeTables = z.strictObject({
  $schema: z.literal('./forge-tables.schema.json'),
  $source: z.string().min(1),
  FORGE_MILESTONES: z.array(refineLevel).readonly(),
  FORGE_MAX_REFINE: refineLevel,
  FORGE_PITY_POINTS: z.number().int().min(0).max(100),
  FORGE_STEPS: z.array(forgeStep).readonly(),
  FORGE_PILOT: z.strictObject({ enabled: z.boolean(), itemId: z.number().int().positive() }).readonly(),
  FORGE_FIXED_STATS: z.array(z.union([z.enum(PrimaryAffixStat), z.enum(SecondaryAffixStat)])).readonly(),
  FORGE_RANDOM_STATS: z.array(z.enum(PrimaryAffixStat)).readonly(),
  FORGE_SHIELD_SKILLS: z.array(z.string().regex(/^[a-z][a-z0-9_]*$/)).readonly(),
  FORGE_SKILL_ELEMENTS: z.array(z.enum(['fire', 'water', 'wind', 'earth', 'holy'])).readonly(),
  FORGE_AFFIX_BANDS: z.strictObject({
    primary: bands, hp: bands, armorTenths: bands, skillPercent: bands, elementDamage: bands, healing: bands,
  }).readonly(),
}).refine(({ FORGE_MAX_REFINE, FORGE_MILESTONES, FORGE_STEPS }) =>
  FORGE_STEPS.length === FORGE_MAX_REFINE && FORGE_MILESTONES.every((level) => level <= FORGE_MAX_REFINE),
'精煉表須涵蓋每一級，且升階等級不可超過精煉上限。');

export default forgeTables;

/** 可獨立於品質孔位使用的精煉流程和詞綴候選資料。 */
export type ForgeTables = z.infer<typeof forgeTables>;
