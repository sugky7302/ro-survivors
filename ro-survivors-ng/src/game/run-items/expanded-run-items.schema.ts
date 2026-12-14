import { z } from 'zod';
import { ExpandedRunItemSlot } from './run-item.constants';

const label = z.string().regex(/^[a-z][a-zA-Z0-9]*(?:\.[a-zA-Z0-9]+)+$/);
const id = z.string().min(1);
export const numericEffect = z.strictObject({
  kind: z.enum([
    'luck', 'greed', 'exalted', 'exploration', 'regen', 'haste', 'maxHp', 'armor', 'area', 'pickup', 'zeny',
    'discovery', 'moveSpeed', 'castSpeed', 'meleeReach', 'damage', 'crit', 'critDamage',
    'dotDamage', 'flee', 'damageTaken', 'regenRatio', 'lifesteal', 'doubleCast', 'exp',
    'str', 'agi', 'vit', 'int', 'dex', 'luk', 'pierce',
    'pierceDamage', 'fleeDamage', 'statusResist', 'statusDamageTaken', 'elementDamageTaken', 'lowHpHeal',
  ]),
  min: z.number(), max: z.number(), scale: z.number(), unit: z.enum(['percent','meter']).optional(),
}).readonly();
const displayEffect = z.union([numericEffect, z.strictObject({kind: z.literal('halfSlowAndCurse')}).readonly()]);
const effect = z.strictObject({key: id, ratio: z.number()}).readonly();
const item = z.strictObject({
  id, slot: z.enum(ExpandedRunItemSlot), name: label, icon: z.number().int().positive(),
  range: z.tuple([z.number(),z.number()]).readonly(), unit: z.boolean(), expanded: z.literal(true),
  source: id, displayEffects: z.array(displayEffect).readonly(), effects: z.array(effect).readonly(),
}).readonly();

/** 擴充局內道具的比例欄位。 */
export type ExpandedRunItemEffect = z.infer<typeof effect>;

/** 擴充局內道具與顯示效果。 */
export type ExpandedRunItemSpec = z.infer<typeof item>;

/** 驗證擴充寶箱道具、效果範圍與強化比例。 */
export default z.strictObject({
  $schema: z.literal('./expanded-run-items.schema.json'),
  $source: z.string().min(1),
  catalog: z.strictObject({
    EXPANDED_RUN_ITEM_LIST: z.array(item).readonly(),
  }).readonly(),
});
