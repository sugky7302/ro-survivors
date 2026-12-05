import type { CharacterLook, CharacterV1 } from '@entities/character';
import { getCreationClothRows, getDyeDefinitions, getHairStyleIds } from '@shared/lib/assets';
import type { AssetManifest } from '@shared/lib/assets';
import { characterBodyKey } from './paperdoll-appearance';

export interface DyeChoice {
  readonly row: number;
  readonly label: string;
  readonly color?: string;
  readonly locked: boolean;
}

// 來源：build/main-B5fPZH1M.js 的 Dg、e3()、Lv()，以及原作 manifest.characters.dyes。
export function stylistDyes(
  manifest: AssetManifest,
  character: CharacterV1,
  unlocked: readonly (number | string)[],
  bestTowerFloor: number,
): readonly DyeChoice[] {
  const basic = getCreationClothRows(manifest, characterBodyKey(character), character.look.gender);
  const dyes = getDyeDefinitions(manifest);
  return [...new Set([...basic, ...dyes.map(({ row }) => row), character.look.cloth])]
    .sort((left, right) => left - right)
    .map((row) => {
      const dye = dyes.find((entry) => entry.row === row);
      const unlockedByRecord = dye && (unlocked.includes(dye.id) || unlocked.includes(dye.name));
      return {
        row,
        label: row === 0 ? 'Original' : (dye?.name ?? 'Color {n}'),
        color: dye ? `rgb(${dye.rgb.join(' ')})` : undefined,
        locked:
          !basic.includes(row) &&
          row !== character.look.cloth &&
          !unlockedByRecord &&
          !(dye?.name === 'Blood Savage' && bestTowerFloor >= 50),
      };
    });
}

export function isStylistLookAllowed(
  manifest: AssetManifest,
  character: CharacterV1,
  look: CharacterLook,
  unlocked: readonly (number | string)[],
  bestTowerFloor: number,
): boolean {
  if (
    look.gender !== character.look.gender ||
    !getHairStyleIds(manifest, look.gender).includes(look.hair)
  )
    return false;
  const paletteCount = manifest.characters.heads[look.gender]?.[look.hair]?.palettes ?? 1;
  return (
    Number.isInteger(look.hairColor) &&
    look.hairColor >= 0 &&
    look.hairColor < paletteCount &&
    stylistDyes(manifest, character, unlocked, bestTowerFloor).some(
      ({ row, locked }) => row === look.cloth && !locked,
    )
  );
}
