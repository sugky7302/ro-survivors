import { WeaponType } from '../items/item-identifiers';
import { z } from 'zod';
import type { SkillHitFlags } from '../skills/skill-specs.schema';

const id = z.string().min(1);
const ids = z.array(id).readonly();
const numeric = z.record(id, z.number()).readonly();
const byRank = z.array(numeric).readonly();
const hit: z.ZodType<SkillHitFlags> = z.record(id, z.union([z.number(), z.boolean(), z.string()])).readonly();
const gear = z.strictObject({
  weapons: z.array(z.enum(WeaponType)).readonly(), statByRank: byRank.optional(), extByRank: byRank.optional(),
}).readonly();
const detail = z.strictObject({
  extByRank: byRank.optional(),
  gearStat: gear.optional(),
  modHitSkill: id.optional(),
  modHitByRank: z.array(hit).readonly().optional(),
  modAlso: ids.optional(),
  modOwn: numeric.optional(),
}).readonly();
const autoHook = z.strictObject({ skill: id, chance: z.number(), mult: z.number() }).readonly();
const fieldHook = z.strictObject({ skill: id, pctPerSec: z.number(), secs: z.number() }).readonly();
const executeHook = z.strictObject({ skill: id, hp: z.number() }).readonly();
const leechHook = z.strictObject({ skill: id, v: z.number() }).readonly();
const empowerHook = z.strictObject({ skill: id, buff: id, v: z.number(), secs: z.number() }).readonly();
const stepHook = z.strictObject({ k: id, skill: id, buff: id, secs: z.number() }).readonly();

/** 限定武器時可取得的逐階天賦加成。 */
export type TalentGearStatDetail = z.infer<typeof gear>;

/** 單一天賦對命中、額外效果與武器限制的調整。 */
export type TalentEffectDetail = z.infer<typeof detail>;

/** 技能完成後依機率自動追放同一技能的鉤子。 */
export type FinAutoHookSpec = z.infer<typeof autoHook>;

/** 技能完成後產生持續區域的鉤子。 */
export type FinFieldHookSpec = z.infer<typeof fieldHook>;

/** 技能完成後以生命門檻判定額外效果的鉤子。 */
export type FinExecuteHookSpec = z.infer<typeof executeHook>;

/** 技能完成後觸發生命吸取的鉤子。 */
export type FinLeechHookSpec = z.infer<typeof leechHook>;

/** 技能完成後套用指定增益的鉤子。 */
export type FinEmpowerHookSpec = z.infer<typeof empowerHook>;

/** 技能施放期間可觸發指定增益的逐步鉤子。 */
export type StepCastBuffHookSpec = z.infer<typeof stepHook>;

/** 驗證進階天賦效果及各類戰鬥鉤子。陣列順序供模擬器沿用。 */
export default z.strictObject({
  $schema: z.literal('./talent-effects.schema.json'),
  $source: z.string().min(1),
  details: z.record(id, detail).readonly(),
  finAutoHooks: z.array(autoHook).readonly(),
  finFieldHooks: z.array(fieldHook).readonly(),
  finChainSkills: ids,
  finExecuteHooks: z.array(executeHook).readonly(),
  finRefreshSkills: ids,
  finLeechHooks: z.array(leechHook).readonly(),
  finEmpowerHooks: z.array(empowerHook).readonly(),
  stepCastBuffHooks: z.array(stepHook).readonly(),
  allBundleTalentExtKeys: ids,
});
