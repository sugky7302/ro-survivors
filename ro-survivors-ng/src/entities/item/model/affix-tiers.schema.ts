import { z } from 'zod';

/** 單一詞綴在某個階級的數值範圍（下限 < 上限）。 */
const band = z.tuple([z.number().positive(), z.number().positive()])
  .refine(([low, high]) => low < high, '詞綴階級的範圍下限必須小於上限。')
  .readonly();

/** 一個屬性的 T1～T7 七個階級範圍，必須完全不重疊。 */
const tiers = z.array(band).length(7)
  .refine((rows) => rows.every(([, high], index) => index === rows.length - 1 || high < rows[index + 1]![0]),
    '詞綴階級不可重疊：下一階的下限必須大於上一階的上限。')
  .readonly();

/**
 * 詞綴階級表：範圍、裝備等級上限、品質下限與擲階權重底數。
 * 來源為 docs/equipment-tiering/PLAN.md 第 5、6 節。
 */
const schema = z.strictObject({
  $schema: z.literal('./affix-tiers.schema.json'),
  $source: z.string().min(1),
  /** 擲階權重底數：weight(k) = base^(上限−k)。 */
  weightBase: z.number().positive().max(1),
  /** 裝備等級（1／2／3）對應的詞綴階級上限。 */
  equipmentLevelCaps: z.record(z.enum(['1', '2', '3']), z.int().min(1).max(7)),
  /** 品質值（−1～5）對應的詞綴階級下限。 */
  qualityFloors: z.record(z.enum(['-1', '0', '1', '2', '3', '4', '5']), z.int().min(1).max(7)),
  /** 各屬性的 T1～T7 範圍與最小單位。 */
  bands: z.record(z.string().min(1), z.strictObject({
    unit: z.number().positive(),
    ranges: tiers,
  }).readonly()),
}).readonly();

export default schema;
