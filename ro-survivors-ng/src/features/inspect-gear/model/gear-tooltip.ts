import type { GearInstance } from '@entities/account-stash';
import { scoreCardSlots } from '@entities/card';
import {
  calculateItemGearScore, calculateLegacyItemGearScore, formatKeyedGearName, gearTooltipContent, getEquipmentById,
  isTwoHandedWeapon, type EquipmentSlotId, type GearAffix,
} from '@entities/item';
import { JEWEL_TWO_HANDED_MULTIPLIER, scoreJewelSlots } from '@entities/jewel';
import type { JobId } from '@entities/job';
import type { AssetManifest } from '@shared/lib/assets';
import type { Locale, Translator } from '@shared/lib/i18n';
import type { QualityTooltipContent } from '@shared/ui';
import { buildGearDetailFooter } from './gear-detail-footer';

/** 計算單件含卡片與寶石的 GS。資格遷移時沿用上版提示計分輸入。 */
export function computeGearInstanceScore(gear: GearInstance, jobId: JobId, legacy = false): number {
  const def = getEquipmentById(gear.itemId);
  if (!def) return 0;
  const cardSum = scoreCardSlots(gear.cards, jobId);
  const jewelMult = isTwoHandedWeapon(def) ? JEWEL_TWO_HANDED_MULTIPLIER : 1;
  const jewelSum = scoreJewelSlots(gear.jewels as readonly (string | null)[] | undefined, jobId, jewelMult);
  const previous = {
    itemId: gear.itemId, quality: gear.quality, tier: gear.tier, refine: gear.refine,
    forge: gear.forge, affixPoolRules: gear.affixPoolRules,
    affixes: gear.affixes as readonly GearAffix[] | undefined,
  };
  const sockets = { cardScoresSum: cardSum, jewelScoresSum: jewelSum };
  return legacy
    ? calculateLegacyItemGearScore(previous, jobId, sockets)
    : calculateItemGearScore({ ...gear, affixes: previous.affixes }, jobId, sockets);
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
