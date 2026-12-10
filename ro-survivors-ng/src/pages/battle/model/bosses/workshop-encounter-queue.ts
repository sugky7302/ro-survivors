import { z } from 'zod';

const point = z.strictObject({ x: z.number(), y: z.number() });
const number = z.number();
const fireFx = z.enum(['str_firehit1', 'str_firehit2', 'str_firehit3']);

/** 保存區域命中時應套用的狀態、持續區域及視覺效果。 */
export const workshopCueSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('slow'), factor: number.positive(), durationMs: number.positive() }),
  z.strictObject({ kind: z.literal('freeze'), chance: number.min(0).max(1) }),
  z.strictObject({ kind: z.literal('frostVortex') }),
  z.strictObject({ kind: z.literal('windPush'), angle: number }),
  z.strictObject({ kind: z.literal('galeDash'), to: point }),
  z.strictObject({ kind: z.literal('driftFire'), point, fx: fireFx, first: z.boolean() }),
  z.strictObject({ kind: z.literal('boardWave'), point, audible: z.boolean() }),
]);

/** 保存追蹤落點、持續區域、移動及尚未投放的預警。 */
export const workshopJobSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.enum(['coldBolt', 'stormGust']), fallback: point, dx: number, dy: number }),
  z.strictObject({ kind: z.literal('frostNova'), origin: point, innerRadius: number.nonnegative(), radius: number.positive() }),
  z.strictObject({ kind: z.literal('windPush'), angle: number, elapsed: number.positive() }),
  z.strictObject({ kind: z.literal('galeBurst'), first: z.boolean() }),
  z.strictObject({ kind: z.literal('driftDash'), to: point }),
  z.strictObject({ kind: z.literal('driftWarning'), from: point, to: point, windupMs: number.positive(),
    fx: fireFx, first: z.boolean() }),
  z.strictObject({ kind: z.literal('steamBoard'), center: point, wave: number.int().min(0).max(3) }),
]);

/** 各地區首領已登記且可續玩的排程資料。 */
export type WorkshopJob = z.infer<typeof workshopJobSchema>;
