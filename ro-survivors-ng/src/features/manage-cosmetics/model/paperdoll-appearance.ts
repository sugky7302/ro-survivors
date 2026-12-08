import { JobId } from '@entities/job';
import type { GearInstance } from '@entities/account-stash';
import type { CharacterV1 } from '@entities/character';
import { applyCosmeticAppearance, type CosmeticSlot, type WornCosmetics } from '@entities/cosmetics';
import { getEquipmentById, GearSlotKind } from '@entities/item';
import {
  resolveEquipmentPartPath,
  type AssetManifest,
  type PaperdollEquipmentAssets,
  type PaperdollEquipmentLook,
} from '@shared/lib/assets';

export function characterBodyKey(character: CharacterV1): string {
  return character.promotion ?? (character.job === 'novice' ? JobId.Swordsman : character.job);
}

export function buildPaperdollLook(
  manifest: AssetManifest,
  character: CharacterV1,
  inventory: readonly GearInstance[],
  worn: WornCosmetics,
): PaperdollEquipmentLook {
  const { gender } = character.look;
  const preferred = characterBodyKey(character);
  const bodyKey = manifest.characters.bodies[preferred]?.[gender] ? preferred : 'swordsman';
  const gearId = (slot: string): number | undefined =>
    inventory.find(({ uid }) => uid === character.equipped?.[slot])?.itemId;
  const weapon = gearId('weapon');
  const secondary = gearId('shield');
  const offhand =
    gearId('offhand') ??
    (secondary && getEquipmentById(secondary)?.slot === GearSlotKind.Weapon ? secondary : undefined);
  const shield = secondary === offhand ? undefined : secondary;
  const type = weapon ? getEquipmentById(weapon)?.wtype : undefined;
  const hasSprite = (slot: CosmeticSlot, id: number) =>
    !!resolveEquipmentPartPath(
      manifest,
      slot === 'weapon' || slot === 'shield' ? slot : 'head',
      bodyKey,
      gender,
      id,
    );
  const appearance = applyCosmeticAppearance(
    {
      headTop: gearId('head_top'),
      headMid: gearId('head_mid'),
      headLow: gearId('head_low'),
      weapon,
      weaponType: type,
      offhand,
      shield,
    },
    worn,
    hasSprite,
  );
  const weaponTypes = Object.fromEntries(
    Object.keys(manifest.equipment.weapons[bodyKey]?.[gender] ?? {}).flatMap((id) => {
      const wtype = getEquipmentById(Number(id))?.wtype;
      return wtype ? [[id, wtype]] : [];
    }),
  );
  for (const id of [appearance.weapon, appearance.offhand]) {
    const wtype = id && getEquipmentById(id)?.wtype;
    if (id && wtype) weaponTypes[id] = wtype;
  }
  return { ...appearance, bodyKey, gender, weaponTypes };
}

// 來源：build/main-B5fPZH1M.js 的 U3()。武器與盾牌的 idle 影格為透明。
export function previewPose(
  equipment?: Pick<PaperdollEquipmentAssets, 'weapon' | 'shield'>,
): 'ready' | 'walk' {
  return equipment?.weapon || equipment?.shield ? 'ready' : 'walk';
}
