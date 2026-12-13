import { z } from 'zod';
import {
  brushSchema, corridorSchema, curveSchema, sealSchema, shrinkingRingSchema, visionSchema,
} from '../monsters/boss-strokes';

const id = z.number().int().positive();
const time = z.number().nonnegative();
const task = { at: time, handle: id, skillKey: z.string().min(1).optional() };
const point = z.strictObject({ x: z.number(), y: z.number() });
const points = z.array(point).min(2).max(96);
const stroke = brushSchema.extend({ points, inkId: id });
const marker = { ...task, point, traceId: id, elapsed: time };
const path = { ...task, points, cleanId: id, shadeId: id, corridor: corridorSchema };

/** 每個待執行工作保留已鎖定的座標與參數。讀檔不重新抽取路徑。 */
export const strokeTasks = [
  z.strictObject({ ...task, type: z.literal('aimStroke'), fallback: point, curve: curveSchema }),
  z.strictObject({ ...task, type: z.literal('startStroke'), stroke, previewId: id }),
  z.strictObject({ ...task, type: z.literal('paintStroke'), stroke, elapsed: time, hit: z.boolean() })
    .refine((v) => v.elapsed < v.stroke.paintMs, '已畫完的筆跡不可再次推進。'),
  z.strictObject({ ...task, type: z.literal('strokeResidue'), stroke }),
  z.strictObject({ ...task, type: z.literal('clearTraces'), ids: z.array(id).min(1).max(2) }),
  z.strictObject({ ...task, type: z.literal('spawnAt'), defId: z.string().min(1), point }),
  z.strictObject({ ...marker, type: z.literal('capturePoint'), progress: time, seal: sealSchema }),
  z.strictObject({ ...marker, type: z.literal('washVision'), vision: visionSchema }),
  z.strictObject({ ...marker, type: z.literal('shrinkRing'), ring: shrinkingRingSchema }),
  z.strictObject({ ...path, type: z.literal('startCorridor'), previewId: id }),
  z.strictObject({ ...path, type: z.literal('moveCorridor'), elapsed: time }),
] as const;
