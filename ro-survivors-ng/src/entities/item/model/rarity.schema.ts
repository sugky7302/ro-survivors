import { z } from 'zod';
import type { qualityColors } from '@shared/lib/quality-colors';
import { EquipmentSlotId, GearSlotKind, LegacyAffixStat, PrimaryAffixStat, RarityIndex, SecondaryAffixStat } from './item-identifiers';

const label = z.string().regex(/^[a-z][a-zA-Z0-9]*(?:\.[a-zA-Z0-9]+)+$/);
const id = z.string().min(1);
const numbers = z.array(z.number()).readonly();
const ids = z.array(id).readonly();
const range = z.tuple([z.number(), z.number()]).readonly();
const slot = z.strictObject({
  id: z.enum(EquipmentSlotId), name: label, gear: z.enum(GearSlotKind),
}).readonly();
const rarity = z.strictObject({
  index: z.enum(RarityIndex), name: label, nameF: label, cls: z.enum(['r0','r1','r2','r3','r4','r5']),
  mult: z.number().positive(), baseMult: z.number().positive(), weight: z.number().nonnegative(),
}).readonly();
const tier = z.strictObject({
  tier: z.union([z.literal(1),z.literal(2),z.literal(3)]),
  mult: z.number().positive(), weaponMult: z.number().positive(),
}).readonly();

/** 裝備欄位與相容部位。 */
export type EquipmentSlotDefinition = z.infer<typeof slot>;

/** 稀有度倍率與從共用色票取得的顯示色。 */
export type RarityDefinition = z.infer<typeof rarity> & ReturnType<typeof qualityColors>;

/** 裝備階級對詞綴及武器的倍率。 */
export type ItemTierDefinition = z.infer<typeof tier>;

/** 驗證裝備欄位、品質、階級和詞綴來源資料。 */
export default z.strictObject({
  $schema: z.literal('./rarity.schema.json'),
  $source: z.string().min(1),
  catalog: z.strictObject({
    EQUIPMENT_SLOTS: z.array(slot).readonly(),
    TWO_HANDED_WEAPON_TYPES: ids,
    PIERCE_ELIGIBLE_WEAPON_TYPES: ids,
    RARITIES: z.array(rarity).readonly(),
    WEAPON_CARD_SLOTS_BY_RARITY: numbers,
    ARMOR_CARD_SLOTS_BY_RARITY: numbers,
    ITEM_TIERS: z.array(tier).readonly(),
    WEAPON_BASE_DAMAGE_RANGE: range,
    RELIC_ITEM_IDS: numbers,
    PRIMARY_AFFIXES: z.record(z.enum(PrimaryAffixStat), z.strictObject({
      stat: id, suffix: label, label,
    }).readonly()).readonly(),
    PRIMARY_AFFIX_BASE_VALUE: z.number(),
    SECONDARY_AFFIXES: z.record(z.enum(SecondaryAffixStat), z.strictObject({
      stat: id, base: z.number(), label,
    }).readonly()).readonly(),
    LEGACY_AFFIX_STAT_MAP: z.record(z.enum(LegacyAffixStat), z.strictObject({
      stat: id, scale: z.number(),
    }).readonly()).readonly(),
    OFFENSIVE_AFFIX_POOL: z.array(z.enum(SecondaryAffixStat)).readonly(),
    DEFENSIVE_AFFIX_POOL: z.array(z.enum(SecondaryAffixStat)).readonly(),
    AFFIX_SLOTS_BY_RARITY: z.array(numbers).readonly(),
    SKILL_AFFIX_DAMAGE_RANGE: range,
    BASIC_AFFIX_BASE_VALUE: z.number(),
    BASIC_ATTACK_SKILL_ID: z.literal('basic'),
  }).readonly(),
});
