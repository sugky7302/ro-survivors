import type { GearInstance } from '@entities/account-stash';
import { scoreCardSlots } from '@entities/card';
import {
  calculateItemGearScore, formatKeyedGearName, gearTooltipContent, getEquipmentById,
  isTwoHandedWeapon, type EquipmentSlotId, type GearAffix,
} from '@entities/item';
import { JEWEL_TWO_HANDED_MULTIPLIER, scoreJewelSlots } from '@entities/jewel';
import type { JobId } from '@entities/job';
import type { AssetManifest } from '@shared/lib/assets';
import type { Locale, Translator } from '@shared/lib/i18n';
import type { QualityTooltipContent } from '@shared/ui';
import { buildGearDetailFooter } from './gear-detail-footer';

/** 計算單件裝備含卡片與寶石的總裝備分數（對應 bundle Xo） */
export function computeGearInstanceScore(gear: GearInstance, jobId: JobId): number {
  const def = getEquipmentById(gear.itemId);
  if (!def) return 0;
  const cardSum = scoreCardSlots(gear.cards, jobId);
  const jewelMult = isTwoHandedWeapon(def) ? JEWEL_TWO_HANDED_MULTIPLIER : 1;
  const jewelSum = scoreJewelSlots(gear.jewels as readonly (string | null)[] | undefined, jobId, jewelMult);
  return calculateItemGearScore(
    {
      itemId: gear.itemId,
      quality: gear.quality,
      tier: gear.tier,
      refine: gear.refine,
      forge: gear.forge,
      affixPoolRules: gear.affixPoolRules,
      affixes: gear.affixes as readonly GearAffix[] | undefined,
    },
    jobId,
    { cardScoresSum: cardSum, jewelScoresSum: jewelSum },
  );
}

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
