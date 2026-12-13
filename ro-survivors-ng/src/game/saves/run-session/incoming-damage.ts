import { z } from 'zod';

/** 一次扣血可歸到怪物攻擊、異常狀態或關卡傷害。 */
const sourceSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.enum(['melee', 'ranged', 'boss', 'explosion']),
    monsterId: z.string().min(1),
    skillKey: z.string().optional(),
  }),
  z.object({ kind: z.literal('status'), statusId: z.string().min(1) }),
  z.object({ kind: z.enum(['meteor', 'hazard']) }),
]).readonly();

/** 辨認傷害來源所需的資料。舊首領腳本有提供招式名稱時一併保存。 */
export type IncomingDamageSource = z.infer<typeof sourceSchema>;

/** 續玩資料只保存扣血加總。缺少前段資料時保留部分統計標記。 */
export const incomingDamageSnapshotSchema = z.object({
  rows: z.array(z.object({
    source: sourceSchema,
    damage: z.number().positive().finite(),
  }).readonly()).readonly(),
  partial: z.boolean(),
}).readonly();

/** 可保存的本局承受傷害統計。 */
export type IncomingDamageSnapshot = z.infer<typeof incomingDamageSnapshotSchema>;
