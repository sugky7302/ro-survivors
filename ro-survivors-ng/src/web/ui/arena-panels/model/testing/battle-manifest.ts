import type { AssetManifest } from '@web/adapters/assets';

/** 提供整合提示所需的最小素材清單。 */
export const MOCK_MANIFEST: AssetManifest = {
  sprites: {},
  icons: { card: 'icons/card.png', jewel_g: 'icons/jewel_g.png' },
  sounds: {},
  bgm: {},
  maps: {},
  characters: { bodies: {}, heads: { m: {}, f: {} } },
  items: {
    '501': { name: 'Red Potion', slots: 0, icon: 'items/501.png', description: [] },
    '656': { name: 'Awakening Potion', slots: 0, icon: 'items/656.png', description: [] },
    '1104': { name: 'Falchion', slots: 3, icon: 'items/1104.png', description: [] },
    '9001': { name: 'Poring Egg', slots: 0, icon: 'items/9001.png', description: [] },
    '22682': { name: 'Lantern Fragment', slots: 0, icon: 'items/22682.png', description: [] },
  },
  cards: {
    '4001': { name: 'Poring Card', image: 'cards/4001.png', description: [] },
  },
  equipment: { headgear: {}, weapons: {}, shields: {}, dual: {} },
  carts: [],
  str: {},
  fxTextures: {},
};
