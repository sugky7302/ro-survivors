import { z } from 'zod';
/** 驗證收藏、寵物蛋及訓練共用的寵物識別碼。 */
export const petIdSchema = z.enum([
  'poring', 'lunatic', 'drops', 'picky', 'savage_babe',
  'baby_desert_wolf', 'rocker', 'familiar', 'mastering', 'whisper',
  'spore', 'poison_spore', 'poporing', 'smokie', 'dokebi',
  'nine_tail', 'willow', 'angeling', 'munak', 'bon_gun',
  'sohee', 'hyegun', 'cat_o_nine_tail', 'moonlight', 'petite',
  'goblin_leader', 'dark_snake_lord', 'garm', 'alice', 'aliza', 'zealotus',
]);
const stat = z.enum([
  'luk', 'critChance', 'damageMult', 'str', 'vit', 'maxHp',
  'int', 'haste', 'regen', 'flee', 'dex', 'damageReduction',
  'agi', 'castHaste', 'maxHpPct', 'potionMult', 'armor', 'regenMoving',
  'speedMult', 'critMult',
]);
const bonus = z.strictObject({stat, value: z.number()}).readonly();
const pet = z.strictObject({
  id: petIdSchema, egg: z.number().int().positive(), acc: z.number().int().positive().optional(),
  battleBonuses: z.literal(true).optional(),
  bonuses: z.array(bonus).readonly(), accessorySprite: z.boolean().optional(),
  from: petIdSchema.optional(), secret: z.boolean().optional(), scale: z.number().positive().optional(),
}).readonly();

/** 收藏及訓練支援的寵物識別碼。 */
export type PetId = z.infer<typeof petIdSchema>;

/** 寵物親密度可影響的屬性加成。 */
export type PetBonus = z.infer<typeof bonus>;

/** 寵物蛋、進化與配件的查表資料。 */
export type PetDefinition = z.infer<typeof pet>;

/** 驗證寵物收藏的道具、進化與加成資料。 */
export default z.strictObject({
  $schema: z.literal('./pet-catalog.schema.json'),
  $source: z.string().min(1),
  catalog: z.strictObject({
    PET_DEFINITIONS: z.array(pet).readonly(),
  }).readonly(),
});
