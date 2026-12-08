import { z } from 'zod';

const festivalBoss = z.strictObject({
  id: z.string().regex(/^[a-z][a-z0-9_]*$/),
  ball: z.number().int().min(0).max(2),
  group: z.literal('festival').optional(),
}).readonly();

/** 用於 v1 快照的頭目球色與共享掉落群組。 */
export type FestivalSnapshotBoss = z.infer<typeof festivalBoss>;

/** 驗證元宵節存檔的頭目識別碼與球色對照。 */
export default z.strictObject({
  $schema: z.literal('./festival-snapshot.schema.json'),
  $source: z.string().min(1),
  FESTIVAL_BOSS_BALLS: z.array(festivalBoss).readonly(),
});
