import { z } from 'zod';

const id = z.string().regex(/^[A-Za-z][A-Za-z0-9_.-]*$/);
const count = z.number().int().min(1).max(16);
const positive = z.number().positive();
const ms = z.number().int().nonnegative();
const damage = { windupMs: ms, multiplier: positive };
const halfAngle = positive.lt(Math.PI);

// 每次只排下一步。時長須對齊模擬步距，避免最後一次移動超出終點。
export const FORMATION_STEP_MS = 20;
const stepped = ms.min(FORMATION_STEP_MS).max(60_000).multipleOf(FORMATION_STEP_MS);

/** 延遲工作的參數與動作樹共用驗證規則，讀檔不重新查詢首領定義。 */
export const formationParams = {
  segment: z.strictObject({ length: positive, width: positive, maxTurn: positive.max(Math.PI),
    intervalMs: ms.positive(), ...damage }),
  cone: z.strictObject({ radius: positive, halfAngle, ...damage }),
  spin: z.strictObject({ radius: positive, speed: z.number().nonnegative(), durationMs: stepped.min(40),
    intervalMs: stepped, multiplier: positive }),
  flight: z.strictObject({ durationMs: stepped, multiplier: positive }),
  charge: z.strictObject({ width: positive, durationMs: ms.positive(), ...damage }),
  fan: z.strictObject({ length: positive, radius: positive, flightMs: ms.min(20).max(60_000),
    pauseMs: ms.max(60_000), ...damage })
    .refine(({ flightMs, pauseMs }) => (2 * flightMs + pauseMs) % FORMATION_STEP_MS === 0,
      '往返與停留的總時間須對齊旋刃的模擬步距。'),
};

/** 隊形與追擊動作。隊員、跑者、旗幟與決鬥場的生命週期由場地管理。 */
export const formationAtoms = [
  z.strictObject({ id, type: z.literal('FormSquad') }),
  z.strictObject({ id, type: z.literal('PoseSquad') }),
  z.strictObject({ id, type: z.literal('CallRunners') }),
  z.strictObject({ id, type: z.literal('StartDuel') }),
  z.strictObject({ id, type: z.literal('RaiseBanner') }),
  z.strictObject({ id, type: z.literal('CounterWindow'), durationMs: ms.positive() }),
  z.strictObject({ id, type: z.literal('TrackingTrail'), count, segment: formationParams.segment }),
  z.strictObject({ id, type: z.literal('SafeRingWaves'), count, width: positive, spacing: positive, halfAngle,
    minTurn: z.number().nonnegative(), turnSpread: z.number().nonnegative(), intervalMs: ms, ...damage }),
  z.strictObject({ id, type: z.literal('AimedCones'), count, intervalMs: ms, cone: formationParams.cone }),
  z.strictObject({ id, type: z.literal('PursuitSpin'), windupMs: stepped, spin: formationParams.spin }),
  z.strictObject({ id, type: z.literal('LineFan'), offsets: z.array(z.number()).min(1).max(16),
    randomSector: positive.optional(), intervalMs: ms.optional(), delayMs: ms.optional(),
    length: positive, width: positive, ...damage }),
  z.strictObject({ id, type: z.literal('ThrowBlade'), length: positive, width: positive,
    windupMs: ms, flight: formationParams.flight }),
  z.strictObject({ id, type: z.literal('ChargeToOffset'), length: positive, delayMs: ms, charge: formationParams.charge }),
  // 快照最多保存八把旋刃。往返分別用八個位元記錄命中。
  z.strictObject({ id, type: z.literal('ReturningBlades'), count: count.max(8), delayMs: ms, fan: formationParams.fan }),
  z.strictObject({ id, type: z.literal('TriangleGap'), radius: positive, width: positive, gap: positive,
    windupMs: ms, centerMs: ms, multiplier: z.number().nonnegative(), trueDamage: positive.max(1).optional() })
    .refine(({ radius, gap, windupMs, centerMs }) => gap < 2 * Math.sqrt(3) * radius && centerMs >= windupMs,
      '缺口須小於三角形邊長。中心預警不可早於邊線結算。'),
] as const;
