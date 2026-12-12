import { z } from 'zod';

const number = z.number();
const positive = number.positive();
const point = z.strictObject({ x: number, y: number });
const index = number.int().nonnegative();
const peerId = number.int().positive();

/** 維持 v1 傳球搭檔的施放柄、實體 ID 和備援座標。 */
export const festivalPeersSchema = z.array(z.tuple([peerId, z.strictObject({ id: peerId, point })])).max(16);

/** 節慶招式在預警開始時讀取玩家、首領或搭檔的位置。 */
export const festivalJobSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('dash'), to: point, durationMs: positive }),
  z.strictObject({ kind: z.literal('crackerAim'), fallback: point, dx: number, dy: number, index }),
  z.strictObject({ kind: z.literal('rootAim'), fallback: point, first: z.boolean() }),
  z.strictObject({ kind: z.literal('thornRing'), innerRadius: positive }),
  z.strictObject({ kind: z.literal('stickyMochi'), fallback: point, index }),
  z.strictObject({ kind: z.literal('mochiPass'), fallback: point, index }),
  z.strictObject({ kind: z.literal('cakeAim'), fallback: point, dx: number, dy: number }),
  z.strictObject({ kind: z.literal('woodBurst'), point, radius: positive, audible: z.boolean() }),
  z.strictObject({ kind: z.literal('stickyTick'), point, radius: positive }),
]);

/** 地面命中會另外播放的效果。先結算效果，再檢查玩家傷害。 */
export const festivalCueSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('firecracker'), point, radius: positive, index, audible: z.boolean() }),
  z.strictObject({ kind: z.literal('cake'), point, radius: positive }),
  z.strictObject({ kind: z.literal('woodBurst'), point, radius: positive, audible: z.boolean(), delayMs: number.nonnegative() }),
  z.strictObject({ kind: z.literal('mochiPass'), from: point, to: point, first: z.boolean() }),
  z.strictObject({ kind: z.literal('stickyMochi') }),
]);

/** 可隨快照保存的節慶專屬工作。 */
export type FestivalJob = z.infer<typeof festivalJobSchema>;
/** 可隨警示保存的命中效果。 */
export type FestivalCue = z.infer<typeof festivalCueSchema>;
