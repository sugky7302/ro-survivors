import { z } from 'zod';

const nameKey = z.string().regex(/^tower\.upgrade\.[a-zA-Z0-9]+\.name$/);

/** 驗證強化名稱、價格、等級上限及效果，並支援重播的既有名稱。 */
export const towerUpgradeSchema = z.strictObject({
  id: z.string().min(1),
  group: z.enum(['dmg', 'pace', 'reach', 'survive']),
  nameKey,
  detailKey: nameKey,
  replayNameKey: z.string().regex(/^tower\.upgrade\.[a-zA-Z0-9]+\.replayName$/).optional(),
  icon: z.string().min(1),
  maximum: z.number().int().positive(),
  costBase: z.number().int().positive(),
  effect: z.strictObject({
    field: z.string().min(1),
    type: z.enum(['add', 'multiply']),
    perRank: z.number().positive(),
  }).readonly(),
}).readonly();

/** 塔內強化的查表資料。重播可使用專屬的顯示名稱。 */
export type TowerUpgrade = z.infer<typeof towerUpgradeSchema>;

/** 驗證現行塔內強化清單。強化順序供塔內介面沿用。 */
export default z.strictObject({
  $schema: z.literal('./tower-upgrades.schema.json'),
  $source: z.string().min(1),
  upgrades: z.array(towerUpgradeSchema).min(1).readonly(),
});
