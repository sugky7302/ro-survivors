import { z } from 'zod';
import { ForgeAffixKind, ForgeQuality } from './forge.constants';

const count = z.int().nonnegative();
const tier = z.int().min(1).max(3);
const rule = z.strictObject({
  fixed: count,
  random: count,
  tiers: z.tuple([tier, tier]).refine(([low, high]) => low <= high, '詞條最低階不得高於最高階。'),
  cardSockets: z.tuple([count, count]),
  jewelSockets: count,
  runeSockets: count,
  kinds: z.array(z.enum(ForgeAffixKind)).min(1)
    .refine(kinds => new Set(kinds).size === kinds.length, '詞條類別不得重複。'),
  specialLimit: count,
  baseMultiplier: z.number().positive(),
  score: count,
});

/** 將七個存檔位置綁定到固定名稱，避免調整數值時誤換品質。 */
const schema = z.strictObject({
  $schema: z.literal('./forge-qualities.schema.json'),
  $source: z.string().min(1),
  FORGE_QUALITIES: z.strictObject({
    [String(ForgeQuality.Poor)]: rule.extend({ key: z.literal('poor') }),
    [String(ForgeQuality.Common)]: rule.extend({ key: z.literal('common') }),
    [String(ForgeQuality.Uncommon)]: rule.extend({ key: z.literal('uncommon') }),
    [String(ForgeQuality.Rare)]: rule.extend({ key: z.literal('rare') }),
    [String(ForgeQuality.Epic)]: rule.extend({ key: z.literal('epic') }),
    [String(ForgeQuality.Legendary)]: rule.extend({ key: z.literal('legendary') }),
    [String(ForgeQuality.Artifact)]: rule.extend({ key: z.literal('artifact') }),
  }),
});

export default schema;
