import { readForgeState, type GearAffix } from '@game/equipment';
import type { GearInstance } from '@game/inventory';
import { localeKeySegment, type TranslateService } from '@web/adapters/locale';
import { formatAffix, formatSlotGearAffix } from '@web/ui/item';

/** 依原裝備的詞綴規則格式化數值，避免升階結果重複套用精煉倍率。 */
export function gearAffixText(gear: GearInstance, affix: GearAffix, i18n: TranslateService): string {
  const format = gear.affixPoolRules !== undefined && !readForgeState(gear) ? formatSlotGearAffix : formatAffix;
  return format(affix, 1, (key, args) => i18n.t(key, args), (id) => `skill.${localeKeySegment(id)}.name`);
}
