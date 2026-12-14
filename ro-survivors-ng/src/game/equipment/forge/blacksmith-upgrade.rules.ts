import type { Character } from '../../characters/character.types';
import { getEquipmentById } from '../equipment.rules';
import { ForgeQuality } from '../forge.constants';
import { readForgeState } from '../forge.rules';
import { materializeGearUpgrade, quoteGearUpgrade } from '../gear-quality-upgrade.rules';
import {
  type AccountStash, type EquipmentReference, type GearInstance,
} from '../../inventory/account-stash';
import { checkGearDiscard, discardGear } from '../../inventory/gear-discard';

/** 驗證升階標的。自己的裝備可在穿戴時升階。 */
export function blacksmithUpgradeDraft(gear: GearInstance, characterId: string, others: readonly EquipmentReference[]) {
  if (gear.baseProgress || gear.unid || (gear.owner && gear.owner !== characterId) ||
      others.some((owner) => owner.id !== characterId && Object.values(owner.equipped).includes(gear.uid))) return undefined;
  return quoteGearUpgrade(gear);
}

/** 在確認時重新驗證標的、價格與候選，回傳單一筆需儲存的庫存。 */
export function performBlacksmithUpgrade(
  stash: AccountStash, character: Character, others: readonly EquipmentReference[],
  uid: string, target: ForgeQuality, choices: Readonly<Record<string, number>>,
): AccountStash | undefined {
  const gear = stash.inventory.find((item) => item.uid === uid);
  const draft = gear && blacksmithUpgradeDraft(gear, character.id, others);
  if (!draft || draft.quality !== target || stash.kafra < draft.kafra || (stash.forgeDust ?? 0) < draft.dust) return undefined;
  const promoted = materializeGearUpgrade(draft, choices);
  if (!promoted) return undefined;
  return {
    ...stash, kafra: stash.kafra - draft.kafra, forgeDust: (stash.forgeDust ?? 0) - draft.dust,
    inventory: stash.inventory.map((entry) => entry.uid === uid ? promoted : entry),
  };
}

/** 取得分解可換得的粉塵。其他品質與新手裝沒有粉塵。 */
export function blacksmithDismantleDust(gear: GearInstance): number {
  const quality = gear.quality ?? ForgeQuality.Common;
  const definition = getEquipmentById(gear.itemId);
  return !gear.mvpOrigin && !gear.baseProgress && definition && !definition.starter && !gear.unid &&
    Number.isInteger(quality) && quality >= ForgeQuality.Epic && quality <= ForgeQuality.Artifact
    ? quality - ForgeQuality.Rare : 0;
}

/** 待選詞綴或有寶石、符文時需先處理；卡片沿用原有退回卡冊規則。 */
export function canDismantleGear(
  stash: AccountStash, gear: GearInstance, character: Character, others: readonly EquipmentReference[],
): boolean {
  const forge = readForgeState(gear);
  return blacksmithDismantleDust(gear) > 0 && !gear.jewels?.some(Boolean) && !gear.runes?.some(Boolean) &&
    !forge?.pending && !forge?.reroll && !gear.qualityUpgrade?.craft?.pending && (gear.forge === undefined || !!forge) &&
    checkGearDiscard(stash, gear.uid, character, others).canDiscard;
}

/** 分解與發放粉塵在同一筆庫存更新完成。重送已消耗的裝備不發獎。 */
export function dismantleBlacksmithGear(
  stash: AccountStash, character: Character, others: readonly EquipmentReference[], uid: string,
): AccountStash | undefined {
  const gear = stash.inventory.find((entry) => entry.uid === uid);
  if (!gear || !canDismantleGear(stash, gear, character, others)) return undefined;
  const forgeDust = (stash.forgeDust ?? 0) + blacksmithDismantleDust(gear);
  if (!Number.isSafeInteger(forgeDust)) return undefined;
  const removed = discardGear(stash, uid, character, others);
  return removed.ok ? { ...removed.stash, forgeDust } : undefined;
}
