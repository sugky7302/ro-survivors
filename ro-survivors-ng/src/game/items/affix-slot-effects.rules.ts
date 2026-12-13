import { SlotAffixStat } from './item-identifiers';

/** 新功能詞綴與角色屬性的對應。 */
export const SLOT_AFFIX_EFFECTS = {
  [SlotAffixStat.CritDamage]: 'critMult',
  [SlotAffixStat.DamageReduction]: 'damageReduction',
} as const;
