import { z } from 'zod';

const n = z.number();
const id = n.int().positive();
const index = n.int().nonnegative();
const ms = n.nonnegative();
const point = z.strictObject({ x: n, y: n });

/** 王座箭雨的取樣規則，保留每波原本的角度及位置變化。 */
export const throneVolleySchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('parallel'), delayMs: ms, facing: n, shift: n }),
  z.strictObject({ kind: z.literal('tracking'), delayMs: ms, facing: n }),
  z.strictObject({ kind: z.literal('fan'), delayMs: ms, facing: n }),
  z.strictObject({ kind: z.literal('salvo'), delayMs: ms, facing: n, distance: ms }),
]);

/** 哥布林招式在快照中保留延遲動作、動畫及一次命中狀態。 */
export const goblinJobSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('volley'), wave: throneVolleySchema, fallback: point.optional() }),
  z.strictObject({ kind: z.literal('spinSpear'), from: point, heading: n, sign: n, traceId: id, elapsed: ms, hit: z.boolean() }),
  z.strictObject({ kind: z.literal('hookSpark') }),
  z.strictObject({ kind: z.literal('hookPull'), traceId: id, elapsed: ms, dt: ms }),
  z.strictObject({ kind: z.literal('clearTrace'), traceId: id }),
  z.strictObject({ kind: z.literal('netFlight'), from: point, to: point, angle: n, spin: n, elapsed: ms }),
  z.strictObject({ kind: z.literal('startSpears'), fallback: point, index }),
  z.strictObject({ kind: z.literal('spearFlight'), from: point, to: point, angle: n, index, elapsed: ms }),
  z.strictObject({ kind: z.literal('lightningHop'), fallback: point, from: point, index }),
  z.strictObject({ kind: z.literal('tridentFlight'), from: point, to: point, sign: n, elapsed: ms }),
  z.strictObject({ kind: z.literal('startTrident'), point, sign: n, initial: n, traceId: id }),
  z.strictObject({ kind: z.literal('tridentArms'), point, sign: n, initial: n, traceId: id, elapsed: ms, nextHit: ms }),
  z.strictObject({ kind: z.literal('siege'), center: point, side: index, gap: n, traceId: id, elapsed: ms, hit: z.boolean() }),
  z.strictObject({ kind: z.literal('tridentBurst'), point, radius: n.positive(), durationMs: ms, magnitude: ms }),
  z.strictObject({ kind: z.literal('lunge'), fallback: point }),
  z.strictObject({ kind: z.literal('moatPose') }),
  z.strictObject({ kind: z.literal('moatEnd') }),
  z.strictObject({ kind: z.literal('storm'), fallback: point, dx: n, dy: n, first: z.boolean() }),
  z.strictObject({ kind: z.literal('furyStart'), heading: n, first: z.boolean() }),
  z.strictObject({ kind: z.literal('furyRing'), heading: n, traceId: id, elapsed: ms, hit: z.boolean() }),
]);

/** 與預警一起保存的命中前效果及命中後動作。 */
export const goblinCueSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('hook') }),
  z.strictObject({ kind: z.literal('net'), goal: point, traceId: id }),
  z.strictObject({ kind: z.literal('spear'), goal: point }),
  z.strictObject({ kind: z.literal('lightningTrident'), fallback: point }),
  z.strictObject({ kind: z.literal('thunder'), point, radius: n.positive(), first: z.boolean() }),
  z.strictObject({ kind: z.literal('treasure'), point, first: z.boolean() }),
  z.strictObject({ kind: z.literal('sweep'), fallback: point }),
  z.strictObject({ kind: z.literal('lunge'), to: point }),
  z.strictObject({ kind: z.literal('trident'), point, radius: n.positive() }),
  z.strictObject({ kind: z.literal('moat'), center: point, effects: z.array(point).length(3), first: z.boolean() }),
  z.strictObject({ kind: z.literal('guards'), center: point, radius: n.positive(), first: z.boolean() }),
  z.strictObject({ kind: z.literal('shaman'), point, radius: n.positive(), first: z.boolean() }),
]);

/** 哥布林可重新執行的排程工作。 */
export type GoblinJob = z.infer<typeof goblinJobSchema>;
/** 警示的哥布林命中規則。 */
export type GoblinCue = z.infer<typeof goblinCueSchema>;
