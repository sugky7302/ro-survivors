import type { GearInstance } from '../inventory/account-stash';
import { getEquipmentById } from './equipment.rules';
import { GearSlotKind } from './equipment.types';

/** 花朵頭飾、連帽披肩與輕便鞋各只計一件。 */
const EXPLORER = new Set([2207, 2502, 2402]);

/** 只在穿戴變更或戰鬥初始化時判定。套卡須分居三個指定部位。 */
export function expeditionSets(items: readonly GearInstance[]) {
  const pieces = new Set<number>();
  let ant = false;
  let zombie = false;
  let skeleton = false;
  for (const gear of items) {
    if (gear.baseProgress && gear.baseProgress.tier >= 2 && EXPLORER.has(gear.itemId)) pieces.add(gear.itemId);
    const slot = getEquipmentById(gear.itemId)?.slot;
    if (slot === GearSlotKind.Acc && gear.cards.includes(99002)) ant = true;
    if (slot === GearSlotKind.Garment && gear.cards.includes(4071)) zombie = true;
    if (slot === GearSlotKind.Weapon && gear.cards.includes(4025)) skeleton = true;
  }
  return { mage: ant && zombie && skeleton, pieces: pieces.size,
    discovery: pieces.size >= 2 ? 0.05 : 0, gold: pieces.size >= 3 ? 0.1 : 0 };
}
