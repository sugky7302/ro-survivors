import {
  createConcurrencyLimiter,
  getCreationClothRows,
  getHairStyleIds,
  isValidClothRow,
  normalizeAssetBase,
  resolveAssetUrl,
  resolveManifestBgmUrl,
  resolveManifestCardImageUrl,
  resolveManifestIconUrl,
  resolveManifestItemArtUrl,
  resolveManifestItemIconUrl,
  resolveManifestMapUrl,
  resolveManifestSpritePath,
  resolveRunItemIconUrl,
  resolveStageBannerUrl,
  type AssetManifest,
} from './index';

/** 提供可加上衝突項目的最小素材索引。 */
function createSampleManifest(): AssetManifest {
  return {
    sprites: { poring: 'sprites/poring.json' },
    icons: { job_knight: 'icons/job_knight.png' },
    sounds: { poring_move: 'sounds/poring_move.wav' },
    bgm: { prontera: 'bgm/prontera.mp3' },
    maps: { prontera_plaza: 'maps/prontera_plaza/map.json' },
    characters: {
      bodies: {
        swordsman: {
          m: { json: 'parts/body_swordsman_m.json', palettes: 4 },
          f: { json: 'parts/body_swordsman_f.json', palettes: 4 },
        },
      },
      heads: {
        m: {
          '10': { json: 'parts/head_10_m.json', palettes: 9 },
          '2': { json: 'parts/head_2_m.json', palettes: 9 },
          '1': { json: 'parts/head_1_m.json', palettes: 9 },
        },
        f: {
          '1': { json: 'parts/head_1_f.json', palettes: 9 },
        },
      },
      dyes: [
        { id: 11, name: 'Naranja', creation: true, rgb: [200, 102, 37], row: 17 },
        { id: 99, name: 'Secret', creation: false, rgb: [10, 10, 10], row: 42 },
      ],
    },
    items: {
      '501': {
        name: 'Red Potion',
        slots: 0,
        icon: 'items/501.png',
        description: ['Heal'],
        art: 'items/501_art.png',
      },
    },
    cards: {
      '4001': {
        name: 'Poring Card',
        image: 'cards/4001.png',
        description: ['LUK +2'],
      },
    },
    equipment: {
      headgear: {},
      weapons: {},
      shields: {},
      dual: {},
    },
    carts: ['parts/cart/cart0.json'],
    str: { str_meteor1: 'str/str_meteor1/str.json' },
    fxTextures: { tex_ice: 'fxtex/tex_ice.png' },
  };
}

describe('assets/asset-url', () => {
  it('正規化素材基底路徑並避免重複斜線', () => {
    expect(normalizeAssetBase('assets')).toBe('assets/');
    expect(normalizeAssetBase('/assets/')).toBe('/assets/');
    expect(resolveAssetUrl('/icons/job_knight.png', 'assets')).toBe('assets/icons/job_knight.png');
  });

  it('解析非 manifest 規則路徑（關卡橫幅與局內道具）', () => {
    expect(resolveStageBannerUrl('prontera')).toBe('assets/stages/prontera.jpg');
    expect(resolveRunItemIconUrl('e_dmg', '/assets')).toBe('/assets/runitems/e_dmg.png');
  });

  it('從 manifest 查詢各類素材 URL，缺漏鍵回傳 null', () => {
    const manifest = createSampleManifest();
    expect(resolveManifestIconUrl(manifest, 'job_knight')).toBe('assets/icons/job_knight.png');
    expect(resolveManifestIconUrl(manifest, 'unknown')).toBeNull();
    expect(resolveManifestItemIconUrl(manifest, 501)).toBe('assets/items/501.png');
    expect(resolveManifestItemArtUrl(manifest, 501)).toBe('assets/items/501_art.png');
    expect(resolveManifestCardImageUrl(manifest, 4001)).toBe('assets/cards/4001.png');
    expect(resolveManifestCardImageUrl(manifest, 4318)).toBe('assets/../expansion/cards/4318.png');
    expect(resolveManifestCardImageUrl(manifest, 4324)).toBe('assets/../expansion/cards/4324.png');
    expect(resolveManifestCardImageUrl(manifest, 999999)).toBeNull();
    expect(resolveManifestBgmUrl(manifest, 'prontera')).toBe('assets/bgm/prontera.mp3');
  });

  it('共用索引加入同名素材後仍載入改寫版的擴充地圖及精靈', () => {
    const manifest = {
      ...createSampleManifest(),
      maps: {
        prontera_plaza: 'maps/prontera_plaza/map.json',
        gef_fild10: 'maps/gef_fild10/map.json',
        prt_maze02: 'maps/prt_maze02/map.json',
      },
      sprites: {
        isis: 'sprites/pyramid/isis.json',
        orc_baby: 'sprites/orc_village/orc_baby.json',
        side_winder: 'sprites/labyrinth/side_winder.json',
      },
    };
    expect(resolveManifestMapUrl(manifest, 'gef_fild10')).toBe('assets/../expansion/maps/gef_fild10/map.json');
    expect(resolveManifestMapUrl(manifest, 'prt_maze02')).toBe('assets/../expansion/maps/prt_maze02/map.json');
    expect(resolveManifestMapUrl(manifest, 'prontera_plaza')).toBe('assets/maps/prontera_plaza/map.json');
    expect(resolveManifestSpritePath(manifest, 'orc_baby')).toBe('../expansion/sprites/orc_baby.json');
    expect(resolveManifestSpritePath(manifest, 'side_winder')).toBe('../expansion/sprites/side_winder.json');
    expect(resolveManifestSpritePath(manifest, 'isis')).toBe('sprites/pyramid/isis.json');
    expect(resolveManifestSpritePath(manifest, 'orc_zombie')).toBe('../expansion/sprites/orc_zombie.json');
  });

  it('計算創角可用服裝色盤列、染料合法性與髮型排序', () => {
    const manifest = createSampleManifest();
    expect(getCreationClothRows(manifest, 'swordsman', 'm')).toEqual([0, 1, 2, 3, 17]);
    expect(isValidClothRow(manifest, 'swordsman', 'm', 3)).toBe(true);
    expect(isValidClothRow(manifest, 'swordsman', 'm', 42)).toBe(true);
    expect(isValidClothRow(manifest, 'swordsman', 'm', 99)).toBe(false);
    expect(isValidClothRow(manifest, 'swordsman', 'm', -1)).toBe(false);
    expect(getHairStyleIds(manifest, 'm')).toEqual([1, 2, 10]);
  });

  it('併發限制器不超過同時執行上限', async () => {
    const limit = createConcurrencyLimiter(2);
    let running = 0;
    let peak = 0;

    const results = await Promise.all(
      [1, 2, 3, 4, 5].map((value) =>
        limit(async () => {
          running++;
          peak = Math.max(peak, running);
          await new Promise((resolve) => setTimeout(resolve, 5));
          running--;
          return value * 2;
        }),
      ),
    );

    expect(peak).toBeLessThanOrEqual(2);
    expect(results).toEqual([2, 4, 6, 8, 10]);
  });
});
