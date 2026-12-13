import { z } from 'zod';
import { RunItemSlot } from './run-item.constants';

const label = z.string().regex(/^[a-z][a-zA-Z0-9]*(?:\.[a-zA-Z0-9]+)+$/);
const itemId = z.number().int().positive();
const item = z.strictObject({
  id: z.string().min(1), slot: z.enum(RunItemSlot), name: label, icon: itemId,
  curve: z.string().min(1).optional(),
}).readonly();

/** 局內藥水、靈藥或祝福的基礎目錄。 */
export type RunItemDef = z.infer<typeof item>;

/** 驗證原生局內道具、槽位與適用成長曲線。 */
export default z.strictObject({
  $schema: z.literal('./run-items.schema.json'),
  $source: z.string().min(1),
  catalog: z.strictObject({
    RUN_ITEMS: z.array(item).readonly(),
  }).readonly(),
});
