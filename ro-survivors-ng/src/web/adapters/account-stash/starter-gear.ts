import { characterJob, type Character } from '@game/characters';
import { reconcileSoulLinkerWeapon, createStarterGear, getEquipmentById } from '@game/equipment';
import type { AccountStash, GearInstance } from '@game/inventory';

/** 首次進城發放綁定裝備，已領取的舊悟靈士只處理換杖。 */
export function assignStarterGear(
  character: Character,
  stash: AccountStash,
  nextId: () => string,
): { character: Character; stash: AccountStash } {
  if (character.starterGiven) return reconcileSoulLinkerWeapon(character, stash, nextId);
  const equipped = { ...character.equipped };
  const gear = (characterJob(character.job)?.starterItemIds ?? []).flatMap<GearInstance>(
    (itemId) => {
      const definition = getEquipmentById(itemId);
      if (!definition) return [];
      const owned = stash.inventory.find(item => item.owner === character.id && item.itemId === itemId);
      if (owned) {
        equipped[definition.slot] ??= owned.uid;
        return [];
      }
      const uid = nextId();
      equipped[definition.slot] ??= uid;
      return [createStarterGear(uid, itemId, character.id)];
    },
  );
  return reconcileSoulLinkerWeapon(
    { ...character, equipped, starterGiven: true },
    { ...stash, inventory: [...stash.inventory, ...gear] },
    nextId,
  );
}
