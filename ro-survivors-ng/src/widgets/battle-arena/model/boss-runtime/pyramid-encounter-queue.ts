import { z } from 'zod';

const point = z.strictObject({ x: z.number(), y: z.number() });

/** 預警命中前要播放的金色效果或黑泡泡位置。 */
export const pyramidCueSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('shell') }),
  z.strictObject({ kind: z.literal('goldTile'), point }),
  z.strictObject({ kind: z.literal('mandibles'), point, radius: z.number().positive() }),
  z.strictObject({ kind: z.literal('native'), points: z.array(point).min(1).max(3), radius: z.number().positive() }),
]);

/** 控制器按警示保存的金字塔效果。 */
export type PyramidCue = z.infer<typeof pyramidCueSchema>;
