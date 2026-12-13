import { z } from 'zod';

const point = z.strictObject({ x: z.number(), y: z.number() });

/** 版本 1 快照使用的金幣與黑泡泡演出代碼。讀檔時會展開成共用欄位。 */
export const pyramidCueSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('shell') }),
  z.strictObject({ kind: z.literal('goldTile'), point }),
  z.strictObject({ kind: z.literal('mandibles'), point, radius: z.number().positive() }),
  z.strictObject({ kind: z.literal('native'), points: z.array(point).min(1).max(3), radius: z.number().positive() }),
]);
