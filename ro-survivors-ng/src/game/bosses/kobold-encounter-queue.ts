import { z } from 'zod';

import { formationParams } from '../monsters/boss-formation';

const number = z.number();
const positive = number.positive();
const id = number.int().positive();
const index = number.int().nonnegative();
const point = z.strictObject({ x: number, y: number });

// 版本 1 只保存進度。保留這些固定參數，日後調整招式也能原樣續玩。
export const legacyFormation = {
  segment: { length: 70, width: 64, maxTurn: 0.35, intervalMs: 260, windupMs: 450, multiplier: 1.9 },
  cone: { radius: 470, halfAngle: 0.32, windupMs: 750, multiplier: 2.2 },
  spin: { radius: 120, speed: 95, durationMs: 3000, intervalMs: 500, multiplier: 1.4 },
  flight: { durationMs: 480, multiplier: 2 },
  charge: { width: 76, windupMs: 650, durationMs: 280, multiplier: 2 },
  fan: { length: 300, radius: 28, windupMs: 700, flightMs: 450, pauseMs: 220, multiplier: 2 },
} satisfies { [K in keyof typeof formationParams]: z.infer<typeof formationParams[K]> };

const fan = { count: id.max(8).optional(), fan: formationParams.fan.optional() };
const flight = { length: positive.optional(), radius: positive.optional(), flight: formationParams.flight.optional() };

/** 犬妖陣形、旋刃與追蹤招式在到期時才使用當前的實體。 */
export const koboldJobSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('axeTrack'), fallback: point, from: point, heading: number, index,
    count: id.max(16).optional(), segment: formationParams.segment.optional() }),
  z.strictObject({ kind: z.literal('leaderSlash'), fallback: point, cone: formationParams.cone.optional() }),
  z.strictObject({ kind: z.literal('moveWarning'), warningId: id, endsAt: number }),
  z.strictObject({ kind: z.literal('spinStart'), fallback: point, spin: formationParams.spin.optional() }),
  z.strictObject({ kind: z.literal('spinTick'), fallback: point, warningId: id, elapsed: positive, nextHit: index,
    spin: formationParams.spin.optional() }),
  z.strictObject({ kind: z.literal('throwTick'), fallback: point, from: point, heading: number, elapsed: positive,
    hit: z.boolean(), ...flight }),
  z.strictObject({ kind: z.literal('chargeWindup'), to: point, charge: formationParams.charge.optional() }),
  z.strictObject({ kind: z.literal('fanStart'), fallback: point, ...fan }),
  z.strictObject({ kind: z.literal('fanTick'), fallback: point, from: point, base: number, elapsed: positive,
    outgoing: index.max(255), incoming: index.max(255), ...fan }),
]);

/** 犬妖命中時共用的音效、位移、真實傷害或隊形條件。 */
export const koboldCueSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('axeDust'), to: point, first: z.boolean() }),
  z.strictObject({ kind: z.literal('formation'), memberId: id, to: point, damage: positive, first: z.boolean() }),
  z.strictObject({ kind: z.literal('seismic'), heading: number, fallback: point, first: z.boolean(),
    halfAngle: positive.lt(Math.PI).optional() }),
  z.strictObject({ kind: z.literal('tripleCut'), first: z.boolean() }),
  z.strictObject({ kind: z.literal('throwSword'), fallback: point, flight: formationParams.flight.optional() }),
  z.strictObject({ kind: z.literal('swordCharge'), to: point, durationMs: id.optional() }),
  z.strictObject({ kind: z.literal('comboLine'), first: z.boolean() }),
  z.strictObject({ kind: z.literal('comboCenter') }),
  z.strictObject({ kind: z.literal('chiefSweep'), min: number, max: number }),
]);

/** 從快照恢復後可續行的犬妖招式工作。 */
export type KoboldJob = z.infer<typeof koboldJobSchema>;
/** 與同一筆警示一起保存的招式條件或效果。 */
export type KoboldCue = z.infer<typeof koboldCueSchema>;
