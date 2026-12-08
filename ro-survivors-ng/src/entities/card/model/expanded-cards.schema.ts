import { z } from 'zod';
import { CardCompoundSlot, CardStatusInflictId, CardTargetElement, CardTargetRace, CardTargetSize } from './card-identifiers';
import { cardSchema } from './cards.schema';

const label = z.string().regex(/^[a-z][a-zA-Z0-9]*(?:\.[a-zA-Z0-9]+)+$/);
const itemKey = z.string().regex(/^[1-9][0-9]*$/);
const itemId = z.number().int().positive();
const modifier = { value: z.number(), expanded: z.boolean().optional(), text: label.optional() };
const status = z.strictObject({
  statusId: z.enum(CardStatusInflictId), chance: z.number().min(0).max(1),
  expanded: z.boolean().optional(), text: label.optional(),
});

/** 驗證擴充卡片的額外攻防及狀態詞綴。 */
const expanded = cardSchema.extend({
  expanded: z.literal(true), source: z.string().min(1),
  attackModifiers: z.array(z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('element'), target: z.enum(CardTargetElement), ...modifier }),
    z.strictObject({ kind: z.literal('race'), target: z.enum(CardTargetRace), ...modifier }),
    z.strictObject({ kind: z.literal('size'), target: z.enum(CardTargetSize), ...modifier }),
  ])).readonly().optional(),
  defenseModifiers: z.array(z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('elementResist'), target: z.enum(CardTargetElement), ...modifier }),
    z.strictObject({ kind: z.literal('raceResist'), target: z.enum(CardTargetRace), ...modifier }),
    z.strictObject({ kind: z.literal('sizeResist'), target: z.enum(CardTargetSize), ...modifier }),
  ])).readonly().optional(),
  statusInflicts: z.array(status.readonly()).readonly().optional(),
  statusOnHitTaken: z.array(status.extend({ melee: z.boolean().optional() }).readonly()).readonly().optional(),
}).readonly();
const drop = z.strictObject({
  monsterId: z.string().min(1), cardId: itemId, slot: z.enum(CardCompoundSlot),
  tier: z.number().int().nonnegative(), expanded: z.literal(true),
}).readonly();

/** 擴充卡片的資料及來源。 */
export type ExpandedCardDefinition = z.infer<typeof expanded>;

/** 擴充模式中怪物可掉落的卡片。 */
export type ExpandedCardDrop = z.infer<typeof drop>;

/** 驗證擴充卡片、怪物掉落和原作卡片的擴充狀態效果。 */
export default z.strictObject({
  $schema: z.literal('./expanded-cards.schema.json'),
  $source: z.string().min(1),
  catalog: z.strictObject({
    EXPANDED_CARD_CATALOG: z.record(itemKey, expanded).readonly(),
    EXPANDED_CARD_DROPS: z.array(drop).readonly(),
    ORIGINAL_CARD_EXPANDED_STATUS_INFLICTS: z.record(itemKey, z.array(status.readonly()).readonly()).readonly(),
  }).readonly(),
});
