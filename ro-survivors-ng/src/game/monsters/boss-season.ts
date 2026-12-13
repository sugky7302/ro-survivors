import { z } from 'zod';

const id = z.string().regex(/^[A-Za-z][A-Za-z0-9_.-]*$/);
const amount = z.number().nonnegative();
const positive = z.number().positive();
const ms = amount.int().max(60_000);
const intervalMs = ms.positive();
const count = z.number().int().min(1).max(16);
const line = { length: positive, width: positive };
const warning = { windupMs: intervalMs, multiplier: amount };
const circle = { ...warning, radius: positive };
const flight = { ...warning, projectileRadius: positive, height: amount, spin: z.number() };

/** 延遲瞄準與移動圓環在預警開始時才決定圓心。 */
export const aimedImpactSchema = z.strictObject(circle);

/** 黏性投射物以第一發鎖定玩家，後續落點才套用距離偏移。 */
export const stickyShotSchema = z.strictObject({ ...flight, radius: positive, minDistance: amount, spread: amount });

/** 接力投射物找不到搭檔時，以施放時的目標推算另一端。 */
export const relayShotSchema = z.strictObject({ ...flight, width: positive, minLength: positive, fallbackScale: positive });

/** 躲避區預警須涵蓋有效範圍及角色邊界。 */
export const SHELTER_RADIUS = 85;

/** 每個黏性落點最多登記二十次減速判定。 */
export const STICKY_DURATION_MS = 5000;
export const STICKY_INTERVAL_MS = 250;

/** 可獨立組合的移動路徑、場地圖樣與追蹤動作。 */
export const seasonAtoms = [
  z.strictObject({ id, type: z.literal('ZigzagDash'), count, turnAfter: count, angle: amount.max(Math.PI),
    ...line, leadMs: intervalMs, stepMs: intervalMs, multiplier: amount })
    .refine((v) => v.turnAfter <= v.count, '折返段不得超過衝刺總段數。'),
  z.strictObject({ id, type: z.literal('TrackingRain'), count, intervalMs, spread: amount,
    style: z.enum(['firecracker', 'flour', 'wood']), impact: aimedImpactSchema }),
  z.strictObject({ id, type: z.literal('AxisGrid'), ...line, ...warning, intervalMs, spacing: positive, lanes: count,
    waves: z.array(z.strictObject({ axis: z.enum(['x', 'y']), offset: z.number() })).min(1).max(16) }),
  z.strictObject({ id, type: z.literal('RadialLines'), ...line, ...warning, count, waves: count, phaseStep: z.number(),
    intervalMs, laneGapMs: ms }),
  z.strictObject({ id, type: z.literal('SpiralPairs'), ...circle, count, start: amount, stride: positive,
    angleStep: z.number(), intervalMs }),
  z.strictObject({ id, type: z.literal('ShelteredCircle'), ...circle, count: count.max(4), radius: positive.gt(SHELTER_RADIUS),
    nearTarget: amount, targetSpread: amount, nearSource: amount, sourceSpread: amount }),
  z.strictObject({ id, type: z.literal('RingVolley'), ...circle, minCount: count.min(3), maxCount: count,
    spacing: positive, jitter: amount, projectile: z.strictObject({ radius: positive, height: amount,
      heightSpread: amount, spin: amount, spinSpread: amount }) })
    .refine((v) => v.minCount <= v.maxCount, '齊射數量下限不得大於上限。'),
  z.strictObject({ id, type: z.literal('SectorWaves'), ...circle, waves: count, sectors: count.min(2), intervalMs,
    laneGapMs: ms, windupStepMs: ms }),
  z.strictObject({ id, type: z.literal('ReboundLine'), ...line, ...warning, returnAngle: amount.max(Math.PI),
    intervalMs, windupStepMs: ms, burstDelayMs: ms }),
  z.strictObject({ id, type: z.literal('PulsingRing'), count, intervalMs, delayMs: ms, burstScale: positive,
    innerScale: positive, impact: aimedImpactSchema }),
  z.strictObject({ id, type: z.literal('OffsetLines'), ...line, ...warning, count, intervalMs, windupStepMs: ms,
    offset: amount, spread: amount, reach: amount.max(1), burstDelayMs: ms }),
  z.strictObject({ id, type: z.literal('AlternatingRings'), ...circle, count, innerRadius: positive, intervalMs })
    .refine((v) => v.innerRadius < v.radius, '交替圓環的內徑必須小於外徑。'),
  z.strictObject({ id, type: z.literal('StickyVolley'), count, intervalMs, shot: stickyShotSchema }),
  z.strictObject({ id, type: z.literal('RelayVolley'), count, intervalMs, shot: relayShotSchema }),
] as const;
