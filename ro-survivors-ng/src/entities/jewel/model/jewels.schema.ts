import { z } from 'zod';
import { FixedJewelStatKey, JewelBaseJobId, JewelColor, JewelUtilityKind } from './jewel-identifiers';

const label = z.string().regex(/^[a-z][a-zA-Z0-9]*(?:\.[a-zA-Z0-9]+)+$/);
const id = z.string().min(1);
const color = z.enum(JewelColor);
const stat = z.enum(FixedJewelStatKey);
const utility = z.enum(JewelUtilityKind);
const curve = z.tuple([z.number(),z.number(),z.number(),z.number(),z.number()]).readonly();
const colorMeta = z.strictObject({
  color, name: label, colorLabel: label, icon: id, css: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  allowedSlots: z.array(id).readonly().nullable(), description: label,
}).readonly();
const skill = z.strictObject({
  dmg: z.boolean(), utils: z.array(utility).readonly(), legacy: z.array(utility).readonly().optional(),
}).readonly();

/** 寶石顏色、圖示、語言 key 及鑲嵌限制。 */
export type JewelColorMeta = z.infer<typeof colorMeta>;

/** 技能寶石的傷害與機能資格。 */
export type JewelSkillSpec = z.infer<typeof skill>;

/** 驗證寶石顏色、品質曲線、技能池及合成常數。 */
export default z.strictObject({
  $schema: z.literal('./jewels.schema.json'),
  $source: z.string().min(1),
  catalog: z.strictObject({
    JEWEL_COLORS: z.array(color).readonly(),
    JEWEL_MIN_ITEM_TIER: z.number().int().positive(),
    JEWEL_DOUBLE_SOCKET_MIN_QUALITY: z.number().int().nonnegative(),
    JEWEL_TWO_HANDED_MULTIPLIER: z.number().positive(),
    JEWEL_EASY_MODE_DROP_CHANCE: z.number().min(0).max(1),
    JEWEL_BASIC_SKILL_PREFIX: id,
    JEWEL_COLOR_META: z.record(color, colorMeta).readonly(),
    JEWEL_FIXED_STATS: z.record(z.enum(['g','o','b']), z.array(stat).readonly()).readonly(),
    JEWEL_FIXED_STAT_TO_PLAYER_STAT: z.record(stat, id).readonly(),
    JEWEL_FIXED_STAT_LABELS: z.record(stat, label).readonly(),
    JEWEL_UTILITY_LABELS: z.record(utility, label).readonly(),
    JEWEL_VALUE_CURVES: z.record(id, curve).readonly(),
    JEWEL_SKILL_TABLE: z.record(z.enum(JewelBaseJobId), z.record(id, skill).readonly()).readonly(),
    JEWEL_BREAK_DUST: curve,
    JEWEL_CRAFT_DUST_COST: z.number().int().nonnegative(),
    JEWEL_CRAFT_KAFRA_COST: z.number().int().nonnegative(),
    JEWEL_CRAFT_QUALITY_ODDS: curve,
  }).readonly(),
});
