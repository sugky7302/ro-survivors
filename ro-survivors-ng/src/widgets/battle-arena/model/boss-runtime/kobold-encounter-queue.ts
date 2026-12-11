import { z } from 'zod';

const number = z.number();
const positive = number.positive();
const id = number.int().positive();
const index = number.int().nonnegative();
const point = z.strictObject({ x: number, y: number });

/** 犬妖陣形、旋刃與追蹤招式在到期時才使用當前的實體。 */
export const koboldJobSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('axeTrack'), fallback: point, from: point, heading: number, index }),
  z.strictObject({ kind: z.literal('leaderSlash'), fallback: point }),
  z.strictObject({ kind: z.literal('moveWarning'), warningId: id, endsAt: number }),
  z.strictObject({ kind: z.literal('spinStart'), fallback: point }),
  z.strictObject({ kind: z.literal('spinTick'), fallback: point, warningId: id, elapsed: positive, nextHit: index }),
  z.strictObject({ kind: z.literal('throwTick'), fallback: point, from: point, heading: number, elapsed: positive, hit: z.boolean() }),
  z.strictObject({ kind: z.literal('chargeWindup'), to: point }),
  z.strictObject({ kind: z.literal('fanStart'), fallback: point }),
  z.strictObject({ kind: z.literal('fanTick'), fallback: point, from: point, base: number, elapsed: positive,
    outgoing: index.max(255), incoming: index.max(255) }),
]);

/** 犬妖命中時共用的音效、位移、真實傷害或隊形條件。 */
export const koboldCueSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('axeDust'), to: point, first: z.boolean() }),
  z.strictObject({ kind: z.literal('formation'), memberId: id, to: point, damage: positive, first: z.boolean() }),
  z.strictObject({ kind: z.literal('seismic'), heading: number, fallback: point, first: z.boolean() }),
  z.strictObject({ kind: z.literal('tripleCut'), first: z.boolean() }),
  z.strictObject({ kind: z.literal('throwSword'), fallback: point }),
  z.strictObject({ kind: z.literal('swordCharge'), to: point }),
  z.strictObject({ kind: z.literal('comboLine'), first: z.boolean() }),
  z.strictObject({ kind: z.literal('comboCenter') }),
  z.strictObject({ kind: z.literal('chiefSweep'), min: number, max: number }),
]);

/** 從快照恢復後可續行的犬妖招式工作。 */
export type KoboldJob = z.infer<typeof koboldJobSchema>;
/** 與同一筆警示一起保存的招式條件或效果。 */
export type KoboldCue = z.infer<typeof koboldCueSchema>;
