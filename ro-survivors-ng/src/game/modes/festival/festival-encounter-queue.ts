import { z } from 'zod';
import { aimedImpactSchema, relayShotSchema, stickyShotSchema } from '../../monsters/boss-season';

/** 版本 1 的工作省略這些參數。獨立保留原值，避免平衡調整改寫存檔中的預警。 */
export const legacyFestival = {
  firecracker: { radius: 60, windupMs: 1000, multiplier: 1.5 },
  flour: { radius: 62, windupMs: 1000, multiplier: 1.6 },
  wood: { radius: 70, windupMs: 800, multiplier: 1.6 },
  ring: { radius: 230, windupMs: 700, multiplier: 1.6 },
  sticky: { minDistance: 60, spread: 230, radius: 85, windupMs: 1100, multiplier: 1.6,
    projectileRadius: 13, height: 220, spin: 0.01 },
  relay: { fallbackScale: 1.6, minLength: 60, width: 110, windupMs: 1000, multiplier: 2,
    projectileRadius: 13, height: 90, spin: 0.008 },
} as const;

const number = z.number();
const positive = number.positive();
const point = z.strictObject({ x: number, y: number });
const index = number.int().nonnegative();
const peerId = number.int().positive();
const impact = aimedImpactSchema.optional();
const last = z.boolean().optional();

/** 維持 v1 傳球搭檔的施放柄、實體 ID 和備援座標。 */
export const festivalPeersSchema = z.array(z.tuple([peerId, z.strictObject({ id: peerId, point })])).max(16);

/** 節慶招式在預警開始時讀取玩家、首領或搭檔的位置。 */
export const festivalJobSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('dash'), to: point, durationMs: positive }),
  z.strictObject({ kind: z.literal('crackerAim'), fallback: point, dx: number, dy: number, index, impact }),
  z.strictObject({ kind: z.literal('rootAim'), fallback: point, first: z.boolean(), impact,
    dx: number.optional(), dy: number.optional() }),
  z.strictObject({ kind: z.literal('thornRing'), innerRadius: positive, impact }),
  z.strictObject({ kind: z.literal('stickyMochi'), fallback: point, index, last, shot: stickyShotSchema.optional() }),
  z.strictObject({ kind: z.literal('mochiPass'), fallback: point, index, last, shot: relayShotSchema.optional() }),
  z.strictObject({ kind: z.literal('cakeAim'), fallback: point, dx: number, dy: number, impact }),
  z.strictObject({ kind: z.literal('woodBurst'), point, radius: positive, audible: z.boolean() }),
  z.strictObject({ kind: z.literal('stickyTick'), point, radius: positive }),
]);

/** 地面命中會另外播放的效果。先結算效果，再檢查玩家傷害。 */
export const festivalCueSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('firecracker'), point, radius: positive, index, audible: z.boolean() }),
  z.strictObject({ kind: z.literal('cake'), point, radius: positive }),
  z.strictObject({ kind: z.literal('woodBurst'), point, radius: positive, audible: z.boolean(), delayMs: number.nonnegative() }),
  z.strictObject({ kind: z.literal('mochiPass'), from: point, to: point, first: z.boolean(), width: positive.optional() }),
  z.strictObject({ kind: z.literal('stickyMochi') }),
]);

/** 可隨快照保存的節慶專屬工作。 */
export type FestivalJob = z.infer<typeof festivalJobSchema>;
/** 可隨警示保存的命中效果。 */
export type FestivalCue = z.infer<typeof festivalCueSchema>;
