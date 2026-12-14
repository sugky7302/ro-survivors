import { WeaponType } from '../items/item-identifiers';
import { z } from 'zod';
import { SkillCastMode, SkillTag, SkillType } from './skill.constants';

const id = z.string().min(1);
const number = z.number();
const optionalNumber = number.optional();
const names = z.string().regex(/^skill(?:\.[a-zA-Z0-9]+)+$/);
const stats = z.record(id, number).readonly();
const effect = z.strictObject({
  key: id, base: number, step: number, max: optionalNumber,
}).readonly();
const hit = z.object({
  stun: optionalNumber,
  freeze: optionalNumber,
  slow: optionalNumber,
  slowTime: optionalNumber,
  burn: optionalNumber,
  burnTime: optionalNumber,
  bleed: optionalNumber,
  bleedDps: optionalNumber,
  poison: optionalNumber,
  poisonDps: optionalNumber,
  mark: optionalNumber,
  markTime: optionalNumber,
  knock: optionalNumber,
  pull: optionalNumber,
  weak: optionalNumber,
  weakTime: optionalNumber,
  blind: optionalNumber,
  critBonus: optionalNumber,
  critDmg: optionalNumber,
  frozenBonus: optionalNumber,
  undeadMult: optionalNumber,
  normalMult: optionalNumber,
}).catchall(z.union([number, z.boolean(), z.string()]).optional()).readonly();
/** 共用原作與擴充主動技能的戰鬥格式。 */
export const activeSkillSpec = z.strictObject({
  // 未指定的技能逐擊顯示。拆分單次結算與累計實際命中互斥。
  damageNumbers: z.union([
    z.strictObject({ hitCount: z.int().min(2).max(32) }),
    z.strictObject({ sumHits: z.literal(true) }),
  ]).readonly().optional(),
  id,
  name: names,
  // 普攻沿用武器圖示，因此規格允許空字串。
  icon: z.string(),
  type: z.enum(SkillType),
  tags: z.array(z.union([z.enum(SkillTag), z.enum(['cast', 'hybrid', 'basic'])])).readonly(),
  cdBase: number,
  dmgBase: number,
  dmgScale: number,
  castTime: number,
  castKind: z.enum(SkillCastMode),
  element: id,
  isBolt: z.boolean(),
  countStep: number,
  basicExp: number,
  noRepeat: z.boolean(),
  needsShield: z.boolean().optional(),
  weapons: z.array(z.enum(WeaponType)).readonly().optional(),
  aspects: z.array(id).readonly(),
  range: optionalNumber,
  radius: optionalNumber,
  count: optionalNumber,
  speed: optionalNumber,
  life: optionalNumber,
  duration: optionalNumber,
  tick: optionalNumber,
  ticks: optionalNumber,
  pierce: optionalNumber,
  burst: optionalNumber,
  burstGap: optionalNumber,
  spread: optionalNumber,
  splash: optionalNumber,
  splashPct: optionalNumber,
  grow: optionalNumber,
  repeatHit: optionalNumber,
  aim: id.optional(),
  target: id.optional(),
  sound: id.optional(),
  effects: z.array(effect).readonly().optional(),
  hit: hit.optional(),
}).readonly();
const passive = z.strictObject({
  id, name: names, icon: id, stats,
}).readonly();

/** 供戰鬥執行器使用的技能原型。 */
export type ActiveSkillArchetype = z.infer<typeof activeSkillSpec>['type'];

/** 主動技能調度、施放與命中使用的完整規格。 */
export type ActiveSkillSpec = z.infer<typeof activeSkillSpec>;

/** 被動技能的屬性增量及顯示資料。 */
export type PassiveSkillSpec = z.infer<typeof passive>;

/** 按等級計算的技能效果參數。 */
export type SkillEffectParam = z.infer<typeof effect>;

/** 命中效果的固定數值與原作擴充旗標。 */
export type SkillHitFlags = z.infer<typeof hit>;

/** 驗證戰鬥主動與被動技能，以內部技能識別碼索引。 */
export default z.strictObject({
  $schema: z.literal('./skill-specs.schema.json'),
  $source: z.string().min(1),
  active: z.record(id, activeSkillSpec).readonly(),
  passive: z.record(id, passive).readonly(),
});
