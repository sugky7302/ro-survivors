import { z } from 'zod';

const number = z.number();
const index = number.int().nonnegative();
const point = z.strictObject({ x: number, y: number });

/** 保存吉芬與薩滿招式在各時刻消耗的動作。 */
export const fieldJobSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('bite'), angle: number, first: z.boolean() }),
  z.strictObject({ kind: z.literal('diveTick'), fallback: point, warningId: index.positive(), elapsed: index.positive() }),
  z.strictObject({ kind: z.literal('push'), angle: number, elapsed: index.positive() }),
  z.strictObject({ kind: z.literal('poisonTick') }),
  z.strictObject({ kind: z.literal('sacWatch'), eggId: index.positive(), warningId: index.positive(), endsAt: number, canceled: z.literal(true).optional() }),
  z.strictObject({ kind: z.literal('shamanDraw'), index, point }),
]);

/** 保存命中前後必須結算的場地效果。 */
export const fieldCueSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('bite'), first: z.boolean() }),
  z.strictObject({ kind: z.literal('spit') }),
  z.strictObject({ kind: z.literal('web') }),
  z.strictObject({ kind: z.literal('sac'), eggId: index.positive() }),
  z.strictObject({ kind: z.literal('dive'), fallback: point }),
  z.strictObject({ kind: z.literal('gust'), fallback: point }),
  z.strictObject({ kind: z.literal('grid'), lane: point }),
]);

/** 到期時由首領控制器推進的招式工作。 */
export type FieldJob = z.infer<typeof fieldJobSchema>;
/** 附在預警上的場地招式效果。 */
export type FieldCue = z.infer<typeof fieldCueSchema>;
