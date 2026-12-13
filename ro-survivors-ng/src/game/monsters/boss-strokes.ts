import { z } from 'zod';
import { bossSoundSchema } from './boss-area-effects';
import { CALLIGRAPHY } from './stroke-patterns';

/** 筆尖和場地標記使用相同的模擬步長。殘墨從繪製完成後的第一步開始判定。 */
export const STROKE_STEP_MS = 20;
export const RESIDUE_INTERVAL_MS = 500;

const positive = z.number().positive();
const amount = z.number().nonnegative();
const ratio = amount.max(1);
const ms = z.number().int().min(1).max(60_000);
const interval = ms.multipleOf(STROKE_STEP_MS);
const count = z.number().int().min(1).max(16);
const steps = z.number().int().min(2).max(95);
const id = z.string().regex(/^[A-Za-z][A-Za-z0-9_.-]*$/);

/** 筆尖每筆只命中一次。殘墨在整條路徑上分開判定。 */
export const brushSchema = z.strictObject({
  width: positive, paintMs: ms, lingerMs: z.number().int().min(0).max(32_000),
  damage: amount, residueDamage: amount, sound: bossSoundSchema.optional(),
});

/** 延遲瞄準時使用當下目標作為曲線中心。 */
export const curveSchema = z.strictObject({ reach: positive, bend: amount, steps, sketchMs: ms, brush: brushSchema });

/** 站在標記中累積進度，離開時按比例衰減。到期時先結算爆裂。 */
export const sealSchema = z.strictObject({
  radius: positive, durationMs: interval, captureMs: interval, decay: amount, shrink: ratio,
  burstRadius: positive, multiplier: amount, heal: ratio, sound: bossSoundSchema,
}).refine((s) => s.captureMs < s.durationMs, '佔領必須能在爆裂前完成。');

/** 命中才產生解除視野限制的區域，定期傷害不可晚於到期時間才開始。 */
export const visionSchema = z.strictObject({
  durationMs: interval, distance: positive, radius: positive, intervalMs: interval, damage: amount,
  announcement: z.string().regex(/^battle[.]announcement[.][A-Za-z0-9_]+$/), sound: bossSoundSchema,
}).refine((v) => v.intervalMs < v.durationMs, '洗墨間隔必須短於視野限制時間。');

/** 外圈只負責顯示。安全半徑隨時間線性縮小。 */
export const shrinkingRingSchema = z.strictObject({
  outer: positive, start: positive, end: amount, durationMs: interval, graceMs: z.number().int().nonnegative(),
  intervalMs: interval, damage: amount,
}).refine((r) => r.outer > r.start && r.start > r.end &&
  Math.max(1, Math.ceil(r.graceMs / r.intervalMs)) * r.intervalMs < r.durationMs, '安全圈半徑或首次判定時間無效。');

/** 沿折線前進的安全區。區域長度以沿路徑量得的距離計算。 */
export const corridorSchema = z.strictObject({
  width: positive, length: positive, durationMs: interval, intervalMs: interval, damage: amount,
}).refine((c) => c.intervalMs <= c.durationMs, '安全區判定間隔不可超過持續時間。');

/** 安全路徑多取一段，讓最後一段仍能供角色跟隨。 */
export function corridorSteps(speed: number, durationMs: number, stride: number): number {
  return Math.ceil(speed * (durationMs / 1000) / stride) + 1;
}

const pattern = z.union([z.literal('calligraphy'),
  z.array(z.array(z.tuple([z.number(), z.number()])).min(2).max(96)).min(1).max(16)]);

/** 共用儀式圖樣或直接讀取招式內的自訂折線。 */
export function strokePaths(value: z.infer<typeof pattern>) {
  return value === 'calligraphy' ? CALLIGRAPHY : value;
}

/** 共用的路徑與區域動作。每次施放的隨機筆數與路徑長度均有上限。 */
export const strokeAtoms = [
  z.strictObject({ id, type: z.literal('AimedStrokes'), count, intervalMs: ms, curve: curveSchema }),
  z.strictObject({ id, type: z.literal('PathPattern'), pattern, scale: positive, sketchMs: ms,
    intervalMs: ms, brush: brushSchema }),
  z.strictObject({ id, type: z.literal('WaveStrokes'), minLanes: count, maxLanes: count, spacing: positive,
    steps, stride: positive, amplitude: amount, phaseStep: positive, sketchMs: ms, brush: brushSchema })
    .refine((v) => v.minLanes <= v.maxLanes, '最少筆數不得超過最多筆數。'),
  z.strictObject({ id, type: z.literal('RadialSummon'), count, minionId: id, start: amount, end: positive,
    bend: amount, bendAngle: z.number(), steps, sketchMs: ms, brush: brushSchema }),
  z.strictObject({ id, type: z.literal('CapturePoints'), count, distance: positive, seal: sealSchema }),
  z.strictObject({ id, type: z.literal('ShrinkingRing'), ring: shrinkingRingSchema }),
  z.strictObject({ id, type: z.literal('MovingCorridor'), sketchMs: ms, stride: positive, turn: amount,
    speed: positive, outer: positive, corridor: corridorSchema })
    .refine((v) => corridorSteps(v.speed, v.corridor.durationMs, v.stride) <= 95, '安全路徑最多 96 個點。'),
] as const;
