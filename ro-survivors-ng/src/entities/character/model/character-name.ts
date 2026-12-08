import catalog from '../data/name-filter.data.json';
import type { NameFilterData } from './name-filter.schema';

const { BLOCKED_NAME_PATTERNS, NAME_CHARACTER_SUBSTITUTIONS }: NameFilterData = catalog;

export const CHARACTER_NAME_PATTERN = /^[\p{L}\p{N} _-]{2,16}$/u;

function normalizeToken(token: string): string {
  return Array.from(token.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), (char) =>
    NAME_CHARACTER_SUBSTITUTIONS[char] ?? char,
  ).join('').replace(/[^a-z]/g, '');
}

const filters = BLOCKED_NAME_PATTERNS.map((entry) => {
  const phrase = entry.replace(/\*$/, '');
  const repeatedLetters = [...normalizeToken(phrase)].map((letter) => `${letter}+`).join('');
  return {
    pattern: new RegExp(`^${repeatedLetters}${entry.endsWith('*') ? '' : '$'}`),
    words: phrase.trim().split(/\s+/).length,
  };
});
const singleWordFilters = filters.filter(({ words }) => words === 1);
const phraseFilters = filters.filter(({ words }) => words > 1);

function isBlockedName(name: string): boolean {
  const tokens = (name.match(/[\p{L}\p{N}@$!|]+/gu) ?? []).map(normalizeToken).filter(Boolean);
  for (let index = 0; index < tokens.length; index++) {
    if (singleWordFilters.some(({ pattern }) => pattern.test(tokens[index]))) return true;
    let phrase = tokens[index];
    for (let end = index + 1; end < Math.min(tokens.length, index + 6); end++) {
      phrase += tokens[end];
      if (phraseFilters.some(({ pattern }) => pattern.test(phrase))) return true;
    }
    if (tokens[index].length === 1) {
      let end = index + 1;
      while (tokens[end]?.length === 1) end++;
      if (end - index >= 3) {
        const spaced = tokens.slice(index, end).join('');
        if (filters.some(({ pattern }) => pattern.test(spaced))) return true;
      }
    }
  }
  return false;
}

export type CharacterNameError = 'invalid-name' | 'blocked-name' | 'duplicate-name';

export function characterNameError(
  input: string,
  characters: readonly { readonly id: string; readonly name: string }[],
  currentId?: string,
): CharacterNameError | null {
  const name = input.trim();
  if (!CHARACTER_NAME_PATTERN.test(name)) return 'invalid-name';
  if (isBlockedName(name)) return 'blocked-name';
  return characters.some(({ id, name: existing }) => id !== currentId && existing.toLowerCase() === name.toLowerCase())
    ? 'duplicate-name'
    : null;
}
