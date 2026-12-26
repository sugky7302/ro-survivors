import { z } from 'zod';
import { WIZARD_TRIAL_TALENTS } from './wizard-trial-id';

/** 保存尚未落地的攻擊與下一次觸發時間。已交付的效果不在續玩時重播。 */
export const wizardTrialStateSchema = z.object({
  talent: z.enum(Object.keys(WIZARD_TRIAL_TALENTS) as (keyof typeof WIZARD_TRIAL_TALENTS)[]),
  demo: z.boolean(),
  readyAtMs: z.number().nonnegative(),
  lastCast: z.number().int().nonnegative().optional(),
  pending: z.object({
    dueMs: z.number().nonnegative(),
    targetId: z.number().int().positive(),
    x: z.number(),
    y: z.number(),
    fromX: z.number(),
    fromY: z.number(),
    rawDamage: z.number().nonnegative(),
    primary: z.object({ id: z.number().int().positive(), x: z.number(), y: z.number() }).optional(),
  }).optional(),
});

/** 單局巫師試玩的觸發紀錄。欄位使用模擬時間以支援中斷續玩。 */
export type WizardTrialState = z.infer<typeof wizardTrialStateSchema>;

/** 獨立於原招的落點與傷害基準。落地時仍會重新驗證目標。 */
export type WizardTalentStrike = NonNullable<WizardTrialState['pending']>;
