import { z } from 'zod';
const label = z.string().regex(/^[a-z][a-zA-Z0-9]*(?:\.[a-zA-Z0-9]+)+$/);
const itemIds = z.array(z.number().int().positive()).readonly();
const category = z.strictObject({
  id: z.enum(['all','weapon','head','armor','shield','garment','shoes','acc','mats']),
  name: label, slots: z.array(z.string().min(1)).readonly().nullable(),
}).readonly();
const sort = z.strictObject({
  id: z.enum(['gs','quality','tier','new']), name: label,
}).readonly();

/** 驗證背包分類、排序和共用道具清單。 */
export default z.strictObject({
  $schema: z.literal('./inventory-options.schema.json'),
  $source: z.string().min(1),
  catalog: z.strictObject({
    INVENTORY_CATEGORIES: z.array(category).readonly(),
    INVENTORY_SORT_OPTIONS: z.array(sort).readonly(),
    ORE_IDS: itemIds,
    FESTIVAL_FRAGMENT_IDS: itemIds,
    LEGACY_STARTER_ITEM_IDS: itemIds,
  }).readonly(),
});
