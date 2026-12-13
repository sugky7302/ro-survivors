import { scoreCardSlots } from '../../cards/card.rules';
import type { Character } from '../../characters/character.types';
import { getEquipmentById, isTwoHandedWeapon } from '../equipment.rules';
import type { GearAffix } from '../equipment.types';
import { calculateItemGearScore, calculateLegacyItemGearScore } from '../gearscore.rules';
import type { AccountStash, GearInstance } from '../../inventory/account-stash';
import { EQUIPMENT_SLOTS } from '../../items/rarity.catalog';
import { scoreJewelSlots } from '../../jewels/jewel.rules';
import { JEWEL_TWO_HANDED_MULTIPLIER } from '../../jewels/jewels.catalog';
import type { JobId } from '../../jobs/job.constants';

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

/** 累計穿戴欄的正式 GS。舊分數只供既有入場資格遷移。 */
export function computeCharacterGearScore(character: Character, stash: AccountStash, legacy = false): number {
  let total = 0;
  for (const slot of EQUIPMENT_SLOTS) {
    const uid = character.equipped[slot.id];
    if (!uid) continue;
    const gear = stash.inventory.find((item) => item.uid === uid);
    if (gear) total += computeGearInstanceScore(gear, character.job, legacy);
  }
  return total;
}
