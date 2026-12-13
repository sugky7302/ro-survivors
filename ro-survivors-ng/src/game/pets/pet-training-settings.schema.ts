import { z } from 'zod';

const cost = z.number().int().positive();
const single = z.tuple([cost]).readonly();
const triple = z.tuple([cost, cost, cost]).readonly();
const settings = z.strictObject({
  costs: z.strictObject({
    gather: single, leash: triple, paws: triple, crystal: single, gold: single, instinct: single,
  }).readonly(),
  signatureCosts: z.tuple([cost, cost]).readonly(),
  cooldownReductionSec: z.number().nonnegative(),
  pickup: z.strictObject({
    searchRadius: z.number().positive(),
    speed: z.number().positive(),
    radiusGrowth: z.number().nonnegative(),
    speedGrowth: z.number().nonnegative(),
    restMs: z.number().int().nonnegative(),
    restReductionMs: z.number().int().nonnegative(),
  }).readonly(),
}).refine(({ costs, pickup }) => pickup.restMs >= costs.paws.length * pickup.restReductionMs,
  '快爪滿級時的休息時間不可為負值。').readonly();

/** 固定訓練階數以相容既有存檔。費用依升級順序排列。 */
export type PetTrainingSettings = z.infer<typeof settings>;

/** 驗證帳號寵物訓練的價格、冷卻與拾取參數。 */
export default z.strictObject({
  $schema: z.literal('./pet-training-settings.schema.json'),
  $source: z.string().min(1),
  settings,
});
