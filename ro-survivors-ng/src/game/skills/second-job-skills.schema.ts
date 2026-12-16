import { z } from 'zod';
import { activeSkillSpec } from './skill-specs.schema';
import { skillDefinition } from './skills.schema';

/** 驗證版本化二轉主動技能與附魔的武器參數。 */
export default z.strictObject({
  $schema: z.literal('./second-job-skills.schema.json'),
  $source: z.string().min(1),
  sightrasher: z.strictObject({ skill: skillDefinition, spec: activeSkillSpec }),
  psiMantle: z.strictObject({
    skill: skillDefinition, spec: activeSkillSpec,
    intFactor: z.number().positive(),
    maxHpFactor: z.number().positive(),
    minShield: z.number().nonnegative(),
  }),
  endowQuake: z.strictObject({
    skill: skillDefinition, spec: activeSkillSpec,
    weaponBonus: z.number().positive(),
    splashFactor: z.number().positive(),
    splashRadius: z.number().positive(),
  }),
});
