import { z } from 'zod';
import { TriggerEvent } from './trigger-event';

/** 只允許已驗證的地面範圍技能，避免資料指定無法保存的施法動作。 */
export const triggerSchema = z.strictObject({
  event: z.enum(TriggerEvent),
  chance: z.number().positive().max(1),
  cooldownMs: z.number().int().nonnegative(),
  skill: z.enum(['meteor_storm', 'heavens_drive']),
  level: z.number().int().min(1).max(8),
}).readonly();

/** 指定觸發時機、單件機率、共用冷卻及自動施法的固定等級。 */
export type GearTrigger = z.infer<typeof triggerSchema>;
