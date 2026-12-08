import { z } from 'zod';
import { ELEMENT_LEVELS, MonsterElement, MonsterRace, MonsterSize } from './monster-attributes';

const attributes = z.strictObject({
  element: z.enum(MonsterElement),
  elementLevel: z.literal(ELEMENT_LEVELS),
  race: z.enum(MonsterRace),
  size: z.enum(MonsterSize),
  source: z.string().min(1),
  custom: z.boolean().optional(),
  inOriginalJr: z.boolean().optional(),
}).readonly();

/** 依怪物 ID 索引原作與擴充的防禦屬性。 */
export const monsterAttributesByIdSchema = z.record(z.string().min(1), attributes).readonly();

/** 怪物的屬性、種族、體型及來源，供戰鬥倍率和選關資訊共用。 */
export type MonsterAttributes = z.infer<typeof attributes>;

/** 原生怪物的防禦屬性表。 */
export default z.strictObject({
  $schema: z.literal('./monster-attributes.schema.json'),
  $source: z.string().min(1),
  attributes: monsterAttributesByIdSchema,
});
