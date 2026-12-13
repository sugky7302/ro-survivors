import { z } from 'zod';
import {
  EXPANDED_STATUS_IDS, StatusDirection, StatusEffectCategory, StatusTargetElement,
  StatusTargetRace, StatusTargetTier,
} from './status-effect.constants';

const name = z.string().regex(/^battle(?:\.[a-zA-Z0-9]+)+$/);
const positive = z.number().positive();
const ratio = z.number().min(0).max(1);
const number = z.number().optional();
const flag = z.boolean().optional();
const statusId = z.enum(EXPANDED_STATUS_IDS);
const weights = z.strictObject({
  vit: number, int: number, agi: number, luk: number, mdefOrInt: number,
}).readonly();
const dot = z.strictObject({
  intervalSec: positive,
  maxHpRatioPerTick: ratio,
  minDamage: z.number().nonnegative(),
  minHpFloorRatio: ratio,
  lethal: z.boolean(),
}).readonly();
const modifiers = z.strictObject({
  incapacitated: flag,
  cannotCastSkills: flag,
  wakeOnDamage: flag,
  blockNaturalRegen: flag,
  fleeMult: number,
  hitMult: number,
  atkMult: number,
  defMult: number,
  moveSpeedMult: number,
  lukOverride: number,
  incomingCritBonus: number,
  visionScale: number,
  elementOverride: z.enum(['water', 'earth']).optional(),
}).readonly();
const status = z.strictObject({
  id: statusId,
  name,
  category: z.enum(StatusEffectCategory),
  expanded: z.literal(true),
  expandedDirections: z.array(z.enum(StatusDirection)).readonly(),
  baseDurationSec: positive,
  stackable: z.boolean(),
  maxStacks: z.number().int().positive(),
  immuneTiers: z.array(z.enum(StatusTargetTier)).readonly(),
  immuneElements: z.array(z.enum(StatusTargetElement)).readonly(),
  immuneRaces: z.array(z.enum(StatusTargetRace)).readonly(),
  chanceResistanceWeights: weights,
  durationResistanceWeights: weights,
  dot: dot.optional(),
  modifiers,
  source: z.string().min(1),
}).readonly();

/** 擴充異常狀態的抗性、持續時間及行為修正。 */
export type ExpandedStatusDefinition = z.infer<typeof status>;

/** 驗證各方向的擴充異常狀態及其數值。 */
export default z.strictObject({
  $schema: z.literal('./expanded-statuses.schema.json'),
  $source: z.string().min(1),
  resistanceCapStat: positive,
  dotIntervalSec: positive,
  labelKeys: z.record(statusId, name).readonly(),
  statuses: z.record(statusId, status).readonly(),
});
