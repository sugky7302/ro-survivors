import { describe, expect, it } from 'vitest';
import type { AssetManifest } from '@shared/lib/assets';
import {
  clothChoices,
  generateDraftName,
  hairChoices,
  normalizeDraftLook,
} from './draft-appearance';

const body = { m: { json: 'male', palettes: 2 }, f: { json: 'female', palettes: 1 } };
const sample: AssetManifest = {
  sprites: {},
  maps: {},
  icons: {},
  bgm: {},
  sounds: {},
  items: {},
  cards: {},
  carts: [],
  str: {},
  fxTextures: {},
  equipment: { headgear: {}, weapons: {}, shields: {}, dual: {} },
  characters: {
    bodies: { swordsman: body },
    heads: {
      m: { 1: { json: 'head-1', palettes: 3 }, 20: { json: 'head-20', palettes: 2 } },
      f: { 2: { json: 'head-2', palettes: 1 } },
    },
    dyes: [
      { id: 12, name: 'Rojo', creation: true, rgb: [200, 0, 0], row: 17 },
      { id: 13, name: 'Azul', rgb: [0, 0, 200], row: 18 },
    ],
  },
};

describe('角色建立外觀', () => {
  it('依性別保留合法髮型和髮色，並正規化已失效的選項', () => {
    expect(hairChoices(sample, 'm')).toEqual([1, 20]);
    expect(
      normalizeDraftLook(
        { gender: 'm', hair: 20, hairColor: 1, cloth: 1 },
        sample,
        'swordsman',
        [],
      ),
    ).toEqual({ gender: 'm', hair: 20, hairColor: 1, cloth: 1 });
    expect(
      normalizeDraftLook(
        { gender: 'f', hair: 20, hairColor: 1, cloth: 1 },
        sample,
        'swordsman',
        [],
      ),
    ).toEqual({ gender: 'f', hair: 2, hairColor: 0, cloth: 0 });
  });

  it('顯示基本色、新角色染色與已解鎖染色', () => {
    expect(clothChoices(sample, 'swordsman', 'm', [])).toEqual([0, 1, 17]);
    expect(clothChoices(sample, 'swordsman', 'm', [12, 13])).toEqual([0, 1, 17, 18]);
  });
});

describe('角色名稱隨機組合', () => {
  it('依原作順序組合首尾音節與選用的中間音節', () => {
    expect(generateDraftName([0, 0, 0, 0])).toBe('Karan');
    expect(generateDraftName([0.999, 0.5, 0, 0.999])).toBe('Elus');
  });
});
