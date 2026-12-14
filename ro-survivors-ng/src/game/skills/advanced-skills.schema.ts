import { z } from 'zod';
import { AdvancedJob } from '../characters/advancement';
import { JobId } from '../jobs/job.constants';
import { SkillTag, SkillType } from './skill.constants';

const positive = z.number().positive();
const definition = z.strictObject({
  id: z.string().regex(/^advanced_[a-z_]+$/),
  key: z.string().regex(/^advanced[A-Z][a-zA-Z]+$/),
  icon: z.string().min(1), job: z.enum(JobId), routes: z.array(z.enum(AdvancedJob)).min(1),
  branch: z.union([z.literal(0), z.literal(1), z.literal(2)]),
  row: z.union([z.literal(0), z.literal(1)]),
  type: z.enum(SkillType),
  tags: z.array(z.union([z.enum(SkillTag), z.literal('hybrid')])),
  range: positive, sound: z.string().min(1), cooldown: positive,
  duration: positive.optional(), damage: positive.optional(), castTime: positive.optional(),
  radius: positive.optional(), width: positive.optional(), length: positive.optional(),
  reflect: positive.optional(), self: z.boolean().optional(), allowWithoutEnemy: z.boolean().optional(),
  noRepeat: z.boolean().optional(), ground: z.boolean().optional(), healing: z.boolean().optional(),
});

/** 由同一份資料建立技能、天賦與單局規格，避免分支或識別碼漂移。 */
export type AdvancedSkill = z.infer<typeof definition>;

export default z.strictObject({
  $schema: z.literal('./advanced-skills.schema.json'),
  $source: z.string().min(1),
  skills: z.array(definition),
});
