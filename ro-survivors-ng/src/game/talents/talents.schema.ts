import { WeaponType } from '../items/item-identifiers';
import { z } from 'zod';
import { JobId } from '../jobs/job.constants';

const rankStats = z.record(z.string().min(1), z.number()).readonly();
const identifiers = z.array(z.string().min(1)).readonly();
const skillMod = z.strictObject({
  skill: z.string().min(1),
  per: rankStats.optional(),
  flags: identifiers.optional(),
}).readonly();
const startSkill = z.strictObject({
  skill: z.string().min(1),
  level: z.number().int().positive(),
}).readonly();
/** 共用原作與擴充棋盤節點的格式。 */
export const talentNode = z.strictObject({
  id: z.string().min(1),
  job: z.enum(JobId),
  branch: z.union([z.literal(0), z.literal(1), z.literal(2)]),
  row: z.number().int().nonnegative(),
  col: z.number().int().nonnegative(),
  icon: z.string().min(1),
  maxRank: z.number().int().positive(),
  nameKey: z.string().regex(/^talent\.[a-zA-Z0-9]+\.name$/),
  descriptionKeys: z.array(z.string().regex(/^talent\.[a-zA-Z0-9]+\.description\.[1-9][0-9]*$/)).min(1).readonly(),
  req: z.string().min(1).optional(),
  req2: z.string().min(1).optional(),
  path: z.string().min(1).optional(),
  learn: z.string().min(1).optional(),
  /** 沒有指定單一技能時，顯示並可抽到的技能標籤（如 fire）。指定技能者以名稱比對。 */
  tags: z.array(z.string().min(1)).readonly().optional(),
  weapons: z.array(z.enum(WeaponType)).readonly().optional(),
  needsShield: z.boolean().optional(),
  mod: skillMod.optional(),
  start: startSkill.optional(),
  gearStatWeapons: z.array(z.enum(WeaponType)).readonly().optional(),
  statPerRank: rankStats.optional(),
  statByRank: z.array(rankStats).readonly().optional(),
  extKeys: identifiers.optional(),
}).refine((node) => node.maxRank === node.descriptionKeys.length, '每個天賦等級須有一個說明 key。').readonly();

/** 單一節點的配點條件與技能效果。顯示名稱和逐階說明由語系檔解析。 */
export type TalentNodeDefinition = z.infer<typeof talentNode>;

/** 天賦提供的技能修飾量與特殊效果旗標。 */
export type TalentSkillMod = z.infer<typeof skillMod>;

/** 裝備天賦後在戰鬥開始時取得的技能與等級。 */
export type TalentStartSkill = z.infer<typeof startSkill>;

/** 驗證以節點識別碼索引的天賦目錄。 */
export default z.strictObject({
  $schema: z.literal('./talents.schema.json'),
  $source: z.string().min(1),
  nodes: z.record(z.string().min(1), talentNode).refine(
    (nodes) => Object.entries(nodes).every(([id, node]) => id === node.id),
    '天賦索引必須與節點識別碼一致。',
  ).readonly(),
});
