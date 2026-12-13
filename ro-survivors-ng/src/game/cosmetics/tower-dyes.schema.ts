import { z } from 'zod';

const reward = z.strictObject({
  dyeId: z.number().int().positive(),
  name: z.string().min(1),
  floor: z.number().int().positive(),
}).readonly();

/** 驗證塔樓染色的兩種存檔識別碼。編號 31 和 Shadow 保留給頭目獎勵。 */
export default z.strictObject({
  $schema: z.literal('./tower-dyes.schema.json'),
  $source: z.string().min(1),
  rewards: z.array(reward).min(1).readonly().refine(rows => {
    const ids = new Set([31]);
    const names = new Set(['Shadow']);
    for (const { dyeId, name } of rows) {
      if (ids.has(dyeId) || names.has(name)) return false;
      ids.add(dyeId);
      names.add(name);
    }
    return true;
  }, '染色編號與名稱不可重複或占用頭目獎勵。'),
});
