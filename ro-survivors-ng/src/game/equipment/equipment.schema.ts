import { z } from 'zod';
import { triggerSchema } from './gear-effects/trigger-schema';
import { JobId } from '../jobs/job.constants';
import { GearSlotKind, WeaponType } from '../items/item-identifiers';

const label = z.string().regex(/^[a-z][a-zA-Z0-9]*(?:\.[a-zA-Z0-9]+)+$/);
const itemKey = z.string().regex(/^[1-9][0-9]*$/);
const itemId = z.number().int().positive();
const id = z.string().min(1);
const effect = z.strictObject({ stat: id, value: z.number() }).readonly();
const bonus = z.strictObject({ effects: z.array(effect).readonly(), text: label, trigger: triggerSchema.optional() }).readonly();
const base = z.strictObject({
  atk: z.number().optional(), matk: z.number().optional(), def: z.number().optional(),
  wlv: z.number().optional(), elv: z.number().optional(),
}).readonly();
const equipment = z.strictObject({
  id: itemId, name: label, englishName: label.optional(), icon: id.optional(),
  slot: z.enum(GearSlotKind), cardSlots: z.number().int().nonnegative(),
  bonuses: z.array(bonus).readonly(), base: base.optional(),
  starter: z.boolean().optional(), rare: z.boolean().optional(), relic: z.boolean().optional(),
  jobs: z.array(z.enum(JobId)).readonly().optional(), wtype: z.enum(WeaponType).optional(),
  covers: z.array(z.enum(GearSlotKind)).readonly().optional(),
}).readonly();
const implicit = z.strictObject({ key: id, stat: id, baseValue: z.number() }).readonly();

/** 裝備目錄中的詞條、插槽及原生數值。 */
export type EquipmentDefinition = z.infer<typeof equipment>;

/** 裝備詞條與其數值效果。 */
export type ItemBonusDefinition = z.infer<typeof bonus>;

/** 單一裝備效果的角色屬性與增量。 */
export type ItemStatEffect = z.infer<typeof effect>;

/** 原生裝備的基礎攻防數值。 */
export type ItemBaseStats = z.infer<typeof base>;

/** 稀有裝備依階級套用的隱性加成。 */
export type RareImplicitDefinition = z.infer<typeof implicit>;

/** 驗證裝備目錄、隱性加成定義與裝備索引。 */
export default z.strictObject({
  $schema: z.literal('./equipment.schema.json'),
  $source: z.string().min(1),
  catalog: z.strictObject({
    EQUIPMENT_CATALOG: z.record(itemKey, equipment).readonly(),
    RARE_IMPLICIT_DEFINITIONS: z.record(id, implicit).readonly(),
    RARE_IMPLICIT_MAP: z.record(itemKey, z.array(id).readonly()).readonly(),
  }).readonly(),
});
