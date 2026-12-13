import { z } from 'zod';
import { numericEffect } from './expanded-run-items.schema';
import { ExpandedRunItemSlot } from './run-item.constants';

// 減傷由 -1 到 -5 表示品質提高，區間兩端須保留原順序。
const chestEffect = numericEffect.unwrap().extend({
  qualityPoints: z.tuple([z.number(), z.number(), z.number(), z.number(), z.number()]).readonly().optional(),
}).readonly();
const chestItem = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1),
  slot: z.enum({ ...ExpandedRunItemSlot, Deity: 'deity' }),
  icon: z.number().int().positive(),
  effects: z.array(chestEffect).min(1).readonly(),
}).readonly();

/** 百科與選卡使用的數值效果。品質點數依序對應普通至最高品質。 */
export type NumericChestItemEffect = z.infer<typeof chestEffect>;

/** 原生與擴充道具共用的顯示效果，固定敘述不套用數值格式。 */
export type ChestItemEffect = NumericChestItemEffect | { readonly kind: 'halfSlowAndCurse' };

/** 原生寶箱的道具資料。名稱保留來源值，介面依道具識別碼查詢譯文。 */
export type ChestItemDescription = z.infer<typeof chestItem>;

/** 驗證原生寶箱目錄，避免同一識別碼覆蓋先前的選卡資料。 */
export default z.strictObject({
  $schema: z.literal('./chest-items.schema.json'),
  $source: z.string().min(1),
  items: z.array(chestItem).readonly()
    .refine(rows => new Set(rows.map(row => row.id)).size === rows.length, '寶箱道具識別碼必須唯一。')
    .refine(rows => {
      const potion = rows.find(row => row.id === 'p_dmg');
      const effect = potion?.effects[0];
      return potion?.slot === 'potion' && potion.effects.length === 1 && effect?.kind === 'damage'
        && effect.qualityPoints !== undefined && effect.min === effect.qualityPoints[0]
        && effect.max === effect.qualityPoints[4];
    }, '傷害藥水須提供五個品質點數，並與效果區間一致。'),
});
