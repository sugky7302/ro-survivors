import type { GearInstance } from '@game/inventory';
import type { EquipmentSlotId } from '@game/items';
import { computeGearInstanceScore } from '@game/equipment';
import { formatKeyedGearName, gearTooltipContent } from '@web/ui/item';
import type { JobId } from '@game/jobs';
import type { AssetManifest } from '@web/adapters/assets';
import type { Locale, Translator } from '@web/adapters/locale';
import type { QualityTooltipContent } from '@web/ui/controls';
import { buildGearDetailFooter } from './gear-detail-footer';

export { computeGearInstanceScore } from '@game/equipment';

/** 依實例建立已翻譯的完整提示。依檢視角色的職業計算 GS。 */
export function buildGearTooltip(
  gear: GearInstance,
  job: JobId,
  manifest: AssetManifest | null,
  t: Translator,
  locale: Locale,
  slotId?: EquipmentSlotId,
): QualityTooltipContent {
  return gearTooltipContent({
    gear,
    title: formatKeyedGearName(gear, t, locale),
    slotId,
    detailFooter: buildGearDetailFooter(gear, computeGearInstanceScore(gear, job), manifest, t, locale),
  }, t);
}
