import { z } from 'zod';
import { talentNode } from './talents.schema';

/** 驗證只在 S2 技能池生效的專精節點。 */
export default z.strictObject({
  $schema: z.literal('./second-job-talents.schema.json'),
  $source: z.string().min(1),
  nodes: z.record(z.string().min(1), talentNode).refine(
    (nodes) => Object.entries(nodes).every(([id, node]) => id === node.id),
    '天賦索引必須與節點識別碼一致。',
  ).readonly(),
});
