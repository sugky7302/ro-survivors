import data from '../data/affix-slots.data.json';
import type { z } from 'zod';
import type schema from './affix-slots.schema';
import { SlotAffixStat } from './item-identifiers';

/** 經建置資料驗證的部位詞綴表。 */
export const AFFIX_SLOT_DATA = data as z.infer<typeof schema>;

/** 新功能詞綴與角色屬性的對應。 */
export const SLOT_AFFIX_EFFECTS = {
  [SlotAffixStat.CritDamage]: 'critMult',
  [SlotAffixStat.DamageReduction]: 'damageReduction',
} as const;
