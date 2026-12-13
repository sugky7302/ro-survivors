import { readForgeState } from './forge.rules';
/**
 * 裝備詞條效果統一套用（對齊原作 Ri / vL）：
 * 靜態加成＋稀有內建詞條＋隨機詞綴，全部乘上精煉倍率。
 * 獨立成檔以避免 equipment.rules ↔ refine.rules 循環依賴。
 */

import { EQUIPMENT_CATALOG } from './equipment.catalog';
import {
  getAffixStatEffects,
  getEffectiveItemTier,
  getGearBaseBonuses,
  getRareImplicitEffects,
} from './equipment.rules';
import { getGearAffixRefineMultiplier, getGearInnateRefineMultiplier } from './refine.rules';
import type { GearInstance, GearAffix, ItemStatEffect, ItemTier } from './equipment.types';

/** 六項主要素質（原作 ic() 在乘精煉倍率後取整）。 */
const PRIMARY_STAT_KEYS = new Set(['str', 'agi', 'vit', 'int', 'dex', 'luk']);

/** 照原作 Ri()：三類效果（靜態／稀有內建／隨機詞綴）全部乘上精煉倍率 ed(refine)。
 *  六項主要素質不論來源，都在乘倍率後取整：原作的主要素質效果都由
 *  ic(t)=Ka((e,a)=>e[t]+=Math.round(a)) 建立（詞綴 Nu、稀有內建 YO、卡片 de() 都用 lc/rm/g1/im/v1/MP）。 */
export function getGearStatEffects(
  instance: {
    readonly itemId: number;
    readonly tier?: number;
    readonly affixPoolRules?: 1 | 2;
    readonly refine?: number;
    readonly affixes?: readonly unknown[];
    readonly forge?: unknown;
    readonly refinement?: GearInstance['refinement'];
    readonly qualityUpgrade?: GearInstance['qualityUpgrade'];
  },
  fallbackTier: ItemTier = 1,
  roundPrimary = true,
): ItemStatEffect[] {
  const def = EQUIPMENT_CATALOG[instance.itemId];
  if (!def) return [];
  if (readForgeState(instance)) return getAffixStatEffects(instance.affixes as readonly GearAffix[] | undefined);
  const refineMult = getGearAffixRefineMultiplier(instance);
  const innateMult = getGearInnateRefineMultiplier(instance);
  const tier = getEffectiveItemTier(instance, fallbackTier);
  const effects: ItemStatEffect[] = [];

  /** 將倍率套用到單條效果，依指定規則在加總前對主要素質取整。 */
  const push = (effect: ItemStatEffect, multiplier: number): void => {
    const refined = effect.value * multiplier;
    effects.push({
      stat: effect.stat,
      value: roundPrimary && PRIMARY_STAT_KEYS.has(effect.stat) ? Math.round(refined) : refined,
    });
  };

  const innate = [
    ...getGearBaseBonuses(instance.itemId, instance.affixPoolRules).flatMap(({ effects }) => effects),
    ...getRareImplicitEffects(instance.itemId, tier, instance.affixPoolRules),
  ];
  for (const effect of innate) {
    if (!instance.qualityUpgrade?.replacedInnate?.includes(effect.stat)) push(effect, innateMult);
  }
  for (const effect of getAffixStatEffects(instance.affixes as readonly GearAffix[] | undefined)) push(effect, refineMult);

  return effects;
}
