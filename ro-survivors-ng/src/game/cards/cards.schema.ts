import { z } from 'zod';
import { triggerSchema } from '../equipment/gear-effects/trigger-schema';
import { TriggerEvent } from '../equipment/gear-effects/trigger-event';
import { CardCompoundSlot } from './card.constants';

const label = z.string().regex(/^[a-z][a-zA-Z0-9]*(?:\.[a-zA-Z0-9]+)+$/);
const itemKey = z.string().regex(/^[1-9][0-9]*$/);
const itemId = z.number().int().positive();
const effect = z.strictObject({ stat: z.string().min(1), value: z.number() }).readonly();
const procEvent = z.strictObject({
  event: z.enum(TriggerEvent),
  chance: z.number().positive().max(1),
  cooldownMs: z.number().int().positive(),
});
const proc = z.discriminatedUnion('kind', [
  procEvent.extend({ kind: z.literal('burst'), value: z.number().positive().max(5) }),
  procEvent.extend({ kind: z.literal('frost'), value: z.number().int().positive().max(3000) }),
  procEvent.extend({ kind: z.literal('shock'), value: z.number().int().positive().max(1200) }),
  procEvent.extend({ kind: z.literal('heal'), value: z.number().positive().max(0.1) }),
  procEvent.extend({ kind: z.literal('shield'), value: z.number().positive().max(0.2) }),
  procEvent.extend({ kind: z.literal('haste'), value: z.number().positive().max(0.5) }),
  procEvent.extend({ kind: z.literal('refresh'), value: z.number().int().positive().max(2000) }),
]).readonly();

/** 魔物卡片在戰鬥事件發生時判定的效果。同卡共用冷卻時間。 */
export type CardProc = z.infer<typeof proc>;

const bonus = z.strictObject({
  effects: z.array(effect).readonly(), text: label, trigger: triggerSchema.optional(), proc: proc.optional(),
}).readonly();
const filter = z.strictObject({ id: z.union([z.literal('all'),z.enum(CardCompoundSlot)]), label }).readonly();

/** 驗證原生與擴充卡片共同使用的欄位。 */
export const cardSchema = z.strictObject({
  id: itemId, name: label, englishName: label.optional(), monster: z.string().min(1),
  compound: z.enum(CardCompoundSlot), tier: z.number().int().nonnegative(), image: z.string().optional(),
  bonuses: z.array(bonus).readonly(),
});

/** 卡片目錄及其效果。 */
export type CardDefinition = Readonly<z.infer<typeof cardSchema>>;

/** 卡片畫面的部位篩選選項。 */
export type CardFilterOption = z.infer<typeof filter>;

/** 卡片的數值與顯示詞條。 */
export type CardBonusDefinition = z.infer<typeof bonus>;

/** 卡片詞條對角色屬性的增量。 */
export type CardStatEffect = z.infer<typeof effect>;

/** 驗證卡片名稱、鑲嵌限制、詞條與圖示別名。 */
export default z.strictObject({
  $schema: z.literal('./cards.schema.json'),
  $source: z.string().min(1),
  catalog: z.strictObject({
    CARD_CATALOG: z.record(itemKey, cardSchema.readonly()).readonly(),
    CARD_ART_ALIASES: z.record(itemKey, itemId).readonly(),
    CARD_FILTER_SLOTS: z.array(filter).readonly(),
  }).readonly(),
});
