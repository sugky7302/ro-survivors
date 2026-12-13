import { z } from 'zod';

const id = z.string().min(1);
const itemId = z.number().int().positive();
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

/** 局內道具取得時套用的屬性及倍率。 */
export type RunItemStatRatio = z.infer<typeof statRatio>;

/** 戰鬥內部使用的道具槽位、效果與數值區間。 */
export type RunItemSpec = z.infer<typeof runItem>;

/**
 * 驗證實戰使用的數值與語系鍵。原生目錄及擴充道具各有獨立格式。
 */
export default z.strictObject({
  $schema: z.literal('./run-item-specs.schema.json'),
  $source: z.string().min(1),
  runItems: z.record(id, runItem).readonly(),
});
