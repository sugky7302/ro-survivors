import type { CharacterLook } from '@entities/character';
import type { JobId } from '@entities/job';
import { getCreationClothRows, getDyeDefinitions, getHairStyleIds } from '@shared/lib/assets';
import type { AssetManifest } from '@shared/lib/assets';

export function hairChoices(
  manifest: AssetManifest | null,
  gender: CharacterLook['gender'],
): readonly number[] {
  const choices = manifest ? getHairStyleIds(manifest, gender) : [];
  return choices.length ? choices : [1];
}

export function hairColors(manifest: AssetManifest | null, look: CharacterLook): readonly number[] {
  const count = manifest?.characters.heads[look.gender]?.[String(look.hair)]?.palettes ?? 1;
  return Array.from({ length: Math.max(1, count) }, (_, index) => index);
}

/** 依原作染色名稱或舊版編號取得創角用的服裝調色盤。 */
export function clothChoices(
  manifest: AssetManifest | null,
  job: JobId,
  gender: CharacterLook['gender'],
  unlocked: readonly (number | string)[],
): readonly number[] {
  if (!manifest) return [0];
  const extra = getDyeDefinitions(manifest)
    .filter((dye) => unlocked.includes(dye.id) || unlocked.includes(dye.name))
    .map(({ row }) => row);
  return [...new Set([...getCreationClothRows(manifest, job, gender), ...extra])];
}

/** 將創角外觀限制在角色目前可用的髮型與染色。 */
export function normalizeDraftLook(
  look: CharacterLook,
  manifest: AssetManifest | null,
  job: JobId,
  dyes: readonly (number | string)[],
): CharacterLook {
  const styles = hairChoices(manifest, look.gender);
  const hair = styles.includes(look.hair) ? look.hair : styles[0];
  const palette = hairColors(manifest, { ...look, hair });
  const clothes = clothChoices(manifest, job, look.gender, dyes);
  return {
    ...look,
    hair,
    hairColor: palette.includes(look.hairColor) ? look.hairColor : 0,
    cloth: clothes.includes(look.cloth) ? look.cloth : clothes[0],
  };
}

// 來源：build/main-B5fPZH1M.js 的 tG()。
const nameStart = [
  'Ka',
  'Ri',
  'Lu',
  'Mo',
  'Ae',
  'Sel',
  'Dar',
  'Fe',
  'Ny',
  'To',
  'Va',
  'Zen',
  'Mi',
  'Ro',
  'Ash',
  'El',
];
const nameMiddle = ['ra', 'li', 'no', 've', 'ri', 'sa', 'ki', 'ma', 'do', 'ne'];
const nameEnd = ['n', 'ra', 'el', 'is', 'ko', 'th', 'ya', 'on', 'ia', 'us'];

export function generateDraftName(draws: readonly [number, number, number, number]): string {
  const syllable = (parts: readonly string[], draw: number) =>
    parts[Math.floor(draw * parts.length)];
  const [start, withMiddle, middle, end] = draws;
  return (
    syllable(nameStart, start) +
    (withMiddle < 0.5 ? syllable(nameMiddle, middle) : '') +
    syllable(nameEnd, end)
  );
}
