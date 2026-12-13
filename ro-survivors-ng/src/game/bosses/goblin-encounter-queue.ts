import { z } from 'zod';
import { siegeRules } from '../monsters/boss-siege';

/** 版本 1 未記錄的固定參數。保留原值，讓舊工作不受首領資料更新影響。 */
export const legacySiege = {
  spin: { radius: 250, width: 40, rim: 15, durationMs: 1300, multiplier: 2.4 },
  pull: { durationMs: 450, distance: 60, radius: 150, windupMs: 750, multiplier: 2.6 },
  snare: { durationMs: 1300, slow: 0.85, windupMs: 1550, radius: 115, multiplier: 2.6 },
  throw: { radius: 75, windupMs: 750, multiplier: 2 },
  hops: { count: 3, step: 150, intervalMs: 450, radius: 80, windupMs: 600, multiplier: 1.8 },
  arms: { count: 3, speed: 1.15, length: 330, width: 48, intervalMs: 500, multiplier: 1.6 },
  border: { start: 260, end: 50, gap: 65, width: 44, windupMs: 900, durationMs: 2500, multiplier: 2.4 },
  dash: { length: 340, width: 70, windupMs: 650, multiplier: 2.3 },
  storm: { radius: 75, windupMs: 900, multiplier: 2 },
  ring: { gap: 0.9, speed: 196, multiplier: 2.6 },
} satisfies { [K in keyof typeof siegeRules]: z.infer<(typeof siegeRules)[K]> };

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
  z.strictObject({ kind: z.literal('spinSpear'), settings: siegeRules.spin.optional(), from: point, heading: n, sign: n, traceId: id, elapsed: ms, hit: z.boolean() }),
  z.strictObject({ kind: z.literal('hookSpark') }),
  z.strictObject({ kind: z.literal('hookPull'), settings: siegeRules.pull.optional(), traceId: id, elapsed: ms, dt: ms }),
  z.strictObject({ kind: z.literal('clearTrace'), traceId: id }),
  z.strictObject({ kind: z.literal('netFlight'), flightMs: ms.positive().optional(), from: point, to: point, angle: n, spin: n, elapsed: ms }),
  z.strictObject({ kind: z.literal('startSpears'), settings: siegeRules.throw.optional(), fallback: point, index }),
  z.strictObject({ kind: z.literal('spearFlight'), flightMs: ms.positive().optional(), from: point, to: point, angle: n, index, elapsed: ms }),
  z.strictObject({ kind: z.literal('lightningHop'), settings: siegeRules.hops.optional(), fallback: point, from: point, index }),
  z.strictObject({ kind: z.literal('tridentFlight'), from: point, to: point, sign: n, elapsed: ms }),
  z.strictObject({ kind: z.literal('startTrident'), settings: siegeRules.arms.optional(), point, sign: n, initial: n, traceId: id }),
  z.strictObject({ kind: z.literal('tridentArms'), settings: siegeRules.arms.optional(), point, sign: n, initial: n, traceId: id, elapsed: ms, nextHit: ms }),
  z.strictObject({ kind: z.literal('siege'), settings: siegeRules.border.optional(), center: point, side: index, gap: n, traceId: id, elapsed: ms, hit: z.boolean() }),
  z.strictObject({ kind: z.literal('tridentBurst'), point, radius: n.positive(), durationMs: ms, magnitude: ms }),
  z.strictObject({ kind: z.literal('lunge'), settings: siegeRules.dash.optional(), fallback: point }),
  z.strictObject({ kind: z.literal('moatPose') }),
  z.strictObject({ kind: z.literal('moatEnd') }),
  z.strictObject({ kind: z.literal('storm'), settings: siegeRules.storm.optional(), fallback: point, dx: n, dy: n, first: z.boolean() }),
  z.strictObject({ kind: z.literal('furyStart'), settings: siegeRules.ring.optional(), heading: n, first: z.boolean() }),
  z.strictObject({ kind: z.literal('furyRing'), settings: siegeRules.ring.optional(), heading: n, traceId: id, elapsed: ms, hit: z.boolean() }),
]);

/** 與預警一起保存的命中前效果及命中後動作。 */
export const goblinCueSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('hook'), settings: siegeRules.pull.optional() }),
  z.strictObject({ kind: z.literal('net'), settings: siegeRules.snare.optional(), goal: point, traceId: id }),
  z.strictObject({ kind: z.literal('spear'), goal: point }),
  z.strictObject({ kind: z.literal('lightningTrident'), settings: siegeRules.hops.optional(), fallback: point }),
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
