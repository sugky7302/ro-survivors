import { z } from 'zod';

const id = z.string().regex(/^[A-Za-z][A-Za-z0-9_.-]*$/);
const ms = z.number().int().min(1).max(60_000);
const tick = ms.multipleOf(20);
const count = z.number().int().min(1).max(16);
const amount = z.number().nonnegative();
const positive = z.number().positive();
const damage = { windupMs: ms, multiplier: amount };
const strike = { radius: positive, ...damage };
const lane = { length: positive, width: positive, ...damage };
const waves = { count, intervalMs: ms };
const guards = { ...waves, windupMs: ms, width: positive, multiplier: z.literal(0), trueDamage: positive.max(1) };

/** 下列參數同時由首領樹與待執行工作驗證，避免讀檔時接受不合法的計時或幾何。 */
export const siegeRules = {
  spin: z.strictObject({ radius: positive, width: positive, rim: positive, durationMs: tick, multiplier: amount })
    .refine((s) => s.rim < s.radius, '外緣厚度必須小於旋轉半徑。'),
  pull: z.strictObject({ durationMs: ms.min(20), distance: amount, ...strike }),
  snare: z.strictObject({ durationMs: ms, slow: positive.max(1), ...strike }),
  // 長矛圖層在 2,600 ms 清除。最後一幀必須能顯示落地造型。
  throw: z.strictObject({ ...strike, windupMs: ms.max(2580) }),
  hops: z.strictObject({ ...waves, ...strike, step: positive }),
  arms: z.strictObject({ ...waves, intervalMs: tick, speed: positive, length: positive, width: positive, multiplier: amount }),
  border: z.strictObject({ start: positive, end: positive, gap: positive, width: positive, windupMs: tick,
    durationMs: tick, multiplier: amount })
    .refine((s) => s.start > s.end && s.gap < s.start, '收縮起點必須大於終點與缺口半寬。'),
  dash: z.strictObject(lane),
  storm: z.strictObject(strike),
  ring: z.strictObject({ gap: positive.lt(2 * Math.PI), speed: positive.min(20).max(10_000), multiplier: amount }),
};

/** 王座中心與邊界由場地提供。其他圖形可組合於任意首領，朝向與姿勢另由動作樹決定。 */
export const siegeAtoms = [
  z.strictObject({ id, type: z.literal('SpinningLine'), windupMs: ms, spin: siegeRules.spin }),
  z.strictObject({ id, type: z.literal('PullLine'), ...lane, pull: siegeRules.pull }),
  z.strictObject({ id, type: z.literal('ThrownSnare'), ...strike, spin: amount, snare: siegeRules.snare }),
  // 同次施放最多保存索引 0 至 2 的三把長矛。
  z.strictObject({ id, type: z.literal('ThrowVolley'), ...waves, count: count.max(3), impact: siegeRules.throw }),
  z.strictObject({ id, type: z.literal('ChasingLine'), ...lane, hops: siegeRules.hops }),
  z.strictObject({ id, type: z.literal('OrbitingArms'), offset: z.number(), arms: siegeRules.arms }),
  z.strictObject({ id, type: z.literal('SpiralBursts'), ...waves, count: count.min(2), ...strike,
    turns: positive, start: amount, spread: amount, soundEvery: count }),
  z.strictObject({ id, type: z.literal('ClosingSquare'), gapSpread: amount.max(1), burstRadius: positive, border: siegeRules.border }),
  z.strictObject({ id, type: z.literal('ThunderCone'), ...strike, halfAngle: positive.max(Math.PI) }),
  z.strictObject({ id, type: z.literal('PursuitDashes'), ...waves, dash: siegeRules.dash }),
  z.strictObject({ id, type: z.literal('ThroneJump'), ...strike }),
  z.strictObject({ id, type: z.literal('AlternatingQuadrants'), ...waves, ...damage, delayMs: ms, spread: amount, finishMs: ms })
    .refine((q) => q.finishMs >= q.delayMs + (q.count - 1) * q.intervalMs + q.windupMs, '收招不得早於最後一次命中。'),
  z.strictObject({ id, type: z.literal('PursuitStorm'), ...waves, delayMs: ms, spread: amount, impact: siegeRules.storm }),
  z.strictObject({ id, type: z.literal('InwardRings'), ...waves, delayMs: ms, angleStep: z.number(),
    recoveryMs: ms, ring: siegeRules.ring }),
  z.strictObject({ id, type: z.literal('GuardLanes'), ...guards, count: count.min(2), length: positive }),
  z.strictObject({ id, type: z.literal('CrossGuards'), ...guards, turn: z.number(), spread: amount, padding: positive }),
] as const;
