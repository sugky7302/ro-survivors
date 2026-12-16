import type { AffixStatKey } from './equipment.types';
import { getAffixStatEffects, getGearBaseBonuses, getRareImplicitEffects } from './equipment.rules';

/** 詞綴實際作用的戰鬥屬性。不產生戰鬥屬性的詞綴（技能傷害等）以自身名稱代表。 */
export function affixEffectKey(stat: string): string {
  return getAffixStatEffects([{ stat: stat as AffixStatKey, value: 0 }])[0]?.stat ?? stat;
}

/** 底材固定屬性與稀有隱性屬性所佔用的戰鬥屬性。隨機詞綴不可再抽到同一個屬性。 */
export function innateEffectKeys(itemId: number, affixPoolRules?: 1 | 2, itemTier = 1): ReadonlySet<string> {
  return new Set([
    ...getGearBaseBonuses(itemId, affixPoolRules).flatMap(({ effects }) => effects),
    ...getRareImplicitEffects(itemId, itemTier, affixPoolRules),
  ].map(({ stat }) => stat));
}
