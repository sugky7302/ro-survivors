import type { CharacterLook } from '../character.types';

/** 按素材索引順序合併創角基本染色及帳號已解鎖的染色。 */
export function draftClothRows(
  basic: readonly number[], dyes: readonly { id: number; name: string; row: number }[],
  unlocked: readonly (number | string)[],
): readonly number[] {
  const extra = dyes.filter((dye) => unlocked.includes(dye.id) || unlocked.includes(dye.name)).map(({ row }) => row);
  return [...new Set([...basic, ...extra])];
}

/** 先選擇有效髮型，再依該髮型的調色盤校正髮色。沒有素材時使用初始造型。 */
export function resolveDraftLook(
  look: CharacterLook, styles: readonly number[], paletteCount: (hair: number) => number, clothes: readonly number[],
): CharacterLook {
  const hair = styles.includes(look.hair) ? look.hair : styles[0] ?? 1;
  const valid = Number.isInteger(look.hairColor) && look.hairColor >= 0 && look.hairColor < Math.max(1, paletteCount(hair));
  return { ...look, hair, hairColor: valid ? look.hairColor : 0, cloth: clothes.includes(look.cloth) ? look.cloth : clothes[0] ?? 0 };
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

/** 以四次外部抽樣依序決定首音、是否使用中間音、中間音與尾音。 */
export function generateDraftName(draws: readonly [number, number, number, number]): string {
  /** 依抽樣值選取一個音節。 */
  const syllable = (parts: readonly string[], draw: number) =>
    parts[Math.floor(draw * parts.length)];
  const [start, withMiddle, middle, end] = draws;
  return (
    syllable(nameStart, start) +
    (withMiddle < 0.5 ? syllable(nameMiddle, middle) : '') +
    syllable(nameEnd, end)
  );
}
