import { z } from 'zod';

const cardDrop = z.strictObject({
  monsterId: z.string().min(1),
  cardId: z.number().int().positive(),
  slot: z.string().min(1),
  tier: z.number().int().positive(),
}).readonly();

/** 保存一筆怪物與卡片的掉落關聯，包括裝備部位和階層。 */
export type MonsterCardDrop = z.infer<typeof cardDrop>;

/** 原作怪物卡片資料，保留掉落表順序。 */
export default z.strictObject({
  $schema: z.literal('./monster-cards.schema.json'),
  $source: z.string().min(1),
  cards: z.array(cardDrop).min(1).readonly(),
});
