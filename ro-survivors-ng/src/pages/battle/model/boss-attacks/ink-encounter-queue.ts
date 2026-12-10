import { z } from 'zod';

const number = z.number();
const ms = number.nonnegative();
const id = number.int().positive();
const point = z.strictObject({ x: number, y: number });
const points = z.array(point).min(2).max(96);
const stroke = z.strictObject({
  points, width: number.positive(), paintMs: ms.positive(), lingerMs: ms,
  damage: ms, residueDamage: ms, quiet: z.boolean(), inkId: id,
});

/** 蛇王墨跡腳本保存尚未到期的工作，以及影響後續命中的進度。 */
export const inkJobSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('aim'), fallback: point, last: z.boolean() }),
  z.strictObject({ kind: z.literal('startStroke'), stroke, previewId: id }),
  z.strictObject({ kind: z.literal('paint'), stroke, elapsed: ms, hit: z.boolean() }),
  z.strictObject({ kind: z.literal('residue'), stroke }),
  z.strictObject({ kind: z.literal('clear'), ids: z.array(id).min(1).max(2) }),
  z.strictObject({ kind: z.literal('spawn'), defId: z.enum(['ink_snake', 'ink_serpent']), point }),
  z.strictObject({ kind: z.literal('seal'), point, elapsed: ms, progress: ms, traceId: id }),
  z.strictObject({ kind: z.literal('wash'), point, elapsed: ms, traceId: id }),
  z.strictObject({ kind: z.literal('frame'), point, elapsed: ms, traceId: id }),
  z.strictObject({ kind: z.literal('startClean'), points, previewId: id, cleanId: id, shadeId: id }),
  z.strictObject({ kind: z.literal('clean'), points, elapsed: ms, cleanId: id, shadeId: id }),
]);

/** 排程到期後才執行的蛇王墨跡工作。 */
export type InkJob = z.infer<typeof inkJobSchema>;
