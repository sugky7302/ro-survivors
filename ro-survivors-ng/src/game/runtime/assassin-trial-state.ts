import { z } from 'zod';

const number = z.number().nonnegative().finite();
const targetId = z.number().int().positive();

const sonicSequence = z.object({
  primary: targetId,
  secondary: targetId,
  step: z.number().int().min(0).max(7),
  nextMs: number,
  reach: number.max(1000),
  damage: number.max(24_000),
  crit: z.boolean(),
});

const redStrike = z.object({
  source: targetId, x: z.number().finite(), y: z.number().finite(),
  nextMs: number, damage: number.max(18_000),
  reason: z.enum(['crit', 'fallback', 'demo']),
});

/** 保存示範、當前連斬與已使用的投射物批次。舊存檔可省略整組欄位。 */
export const assassinTrialStateSchema = z.object({
  demo: z.boolean(),
  sonic: sonicSequence.optional(),
  venomSpent: z.array(targetId),
  redSince: number.optional(),
  redLastHit: number.optional(),
  redReady: number.optional(),
  red: redStrike.optional(),
});

/** 單一試玩天賦的可續玩狀態。未選卡時不分配。 */
export type AssassinTrialState = z.infer<typeof assassinTrialStateSchema>;
