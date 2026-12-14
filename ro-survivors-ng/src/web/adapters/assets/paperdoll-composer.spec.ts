import {
  composePaperdollLayers, getSpriteFrameEntry, loadPaperdollBodyAndHead, personalCosmeticOptions,
  resolveEquipmentSpritePaths, selectEquipmentAttackAction, type AssetManifest, type SpriteAsset,
  type SpriteData,
} from '@web/adapters/assets';

/** 使用指定錨點建立方向影格，供紙娃娃對齊測試使用。 */
function makeSpriteData(
  anchorX: number,
  anchorY: number,
  actions: SpriteData['actions'] = {
    idle: { delay: 150, dirs: [[[0, anchorX, anchorY]], [[0, anchorX, anchorY]], [[0, anchorX, anchorY]], [[0, anchorX, anchorY]], [[0, anchorX, anchorY]], [[0, anchorX, anchorY]], [[0, anchorX, anchorY]], [[0, anchorX, anchorY]]] },
    walk: { delay: 120, dirs: [[[0, anchorX, anchorY], [1, anchorX + 2, anchorY]]] },
  },
): SpriteData {
  return {
    frames: [
      [0, 0, 32, 48, 16, 40],
      [32, 0, 32, 48, 16, 40],
    ],
    actions,
  };
}

/** 將影格與錨點組成不需要下載圖片的測試素材。 */
function makeAsset(anchorX: number, anchorY: number, actions?: SpriteData['actions']): SpriteAsset {
  return {
    image: {} as HTMLImageElement,
    data: makeSpriteData(anchorX, anchorY, actions),
  };
}

const TEST_MANIFEST: AssetManifest = {
  sprites: {},
  icons: {},
  sounds: {},
  bgm: {},
  maps: {},
  characters: { bodies: {}, heads: { m: {}, f: {} }, dyes: [] },
  items: {},
  cards: {},
  equipment: {
    headgear: {
      '2201': { m: 'parts/equip/acc_2201_m.json', f: 'parts/equip/acc_2201_f.json' },
      '2205': { m: 'parts/equip/acc_2205_m.json', f: 'parts/equip/acc_2205_f.json' },
    },
    weapons: {
      assassin: {
        m: {
          '1201': 'parts/equip/wpn_assassin_m_dagger.json',
          '1101': 'parts/equip/wpn_assassin_m_sword.json',
        },
        f: {},
      },
    },
    shields: {
      swordsman: {
        m: { '2101': 'parts/equip/sh_swordsman_m_2101.json' },
        f: {},
      },
    },
    dual: {
      assassin: {
        m: {
          dagger_sword: 'parts/equip/wpn_assassin_m_dagger_sword.json',
        },
        f: {},
      },
    },
  },
  carts: ['parts/cart/cart0.json', 'parts/cart/cart1.json'],
  str: {},
  fxTextures: {},
};

describe('assets/paperdoll-composer', () => {
  it('依體型及職業提供個人造型，缺檔時回退到原本的髮型與服裝', async () => {
    const base = { json: 'base-body.json', palettes: 3 };
    const hair = { json: 'base-hair.json', palettes: 2 };
    const outfit = { json: 'personal-outfit.json', palettes: 1 };
    const customHair = { json: 'personal-hair.json', palettes: 9 };
    const robe = { json: 'personal-robe.json', palettes: 1 };
    const manifest: AssetManifest = {
      ...TEST_MANIFEST,
      characters: {
        bodies: { swordsman: { m: base, f: base }, knight_peco: { m: base, f: base } },
        heads: { m: { 1: hair }, f: { 1: hair } },
        personalCosmetics: {
          outfit: [{ id: 'beach', name: 'Beach', parts: { m: outfit } }],
          hair: [{ id: 'style_1', name: 'Style 1', parts: { m: customHair } }],
          headwear: [{ id: 'ribbon', name: 'Ribbon', parts: { m: hair } }],
          robe: [{ id: 'wings', name: 'Wings', parts: { swordsman: { m: robe } } }],
        },
      },
    };
    const look = { gender: 'm', hair: 1, hairColor: 1, cloth: 2, personal: {
      outfit: 'beach', hair: 'style_1', hairColor: 3, headwear: 'ribbon', robe: 'wings',
    } } as const;
    expect(personalCosmeticOptions(manifest, 'robe', 'm', 'mage')).toEqual([]);
    expect(personalCosmeticOptions(manifest, 'outfit', 'm', 'knight_peco')).toEqual([]);
    expect(personalCosmeticOptions(manifest, 'hair', 'f', 'swordsman')).toEqual([]);
    expect(resolveEquipmentSpritePaths(manifest, { ...look, bodyKey: 'swordsman' })).toMatchObject({
      personalHeadwear: 'base-hair.json', robe: 'personal-robe.json',
    });

    const asset = makeAsset(0, 0);
    const load = vi.fn(async (path: string) => {
      if (path.startsWith('personal')) throw new Error('個人造型缺檔');
      return asset;
    });
    expect(await loadPaperdollBodyAndHead(manifest, 'swordsman', look, load)).toEqual({ body: asset, head: asset });
    expect(load).toHaveBeenCalledWith('personal-outfit.json', 0);
    expect(load).toHaveBeenCalledWith('personal-hair.json', 3);
    expect(load).toHaveBeenCalledWith('base-body.json', 2);
    expect(load).toHaveBeenCalledWith('base-hair.json', 1);
  });

  it('解析刺客雙持、頭飾由下而上與手推車路徑', () => {
    const paths = resolveEquipmentSpritePaths(TEST_MANIFEST, {
      bodyKey: 'assassin',
      gender: 'm',
      headLow: 2201,
      headTop: 2205,
      weapon: 1101,
      offhand: 1201,
      cart: 1,
      weaponTypes: { '1101': 'sword', '1201': 'dagger' },
    });

    // 即使主手是劍，雙持索引仍以短劍開頭。
    expect(paths.weapon).toBe('parts/equip/wpn_assassin_m_dagger_sword.json');
    expect(paths.headgear).toEqual([
      'parts/equip/acc_2201_m.json',
      'parts/equip/acc_2205_m.json',
    ]);
    expect(paths.cart).toBe('parts/cart/cart1.json');
  });

  it('共用背身影格的備戰方向以同一順序顯示背飾，並跟隨服裝錨點', () => {
    const body = makeAsset(0, 0, {
      idle: { delay: 100, dirs: [[], [], [[0, -5, -60]], [[1, 11, -77]]] },
      ready: { delay: 100, dirs: [[], [], [[1, 11, -77]], [[1, 11, -77]]] },
    });
    const robe = makeAsset(0, 0, {
      idle: { delay: 100, dirs: [[], [], [[0, -6, -57]], [[1, 10, -74]]] },
      ready: { delay: 100, dirs: [[], [], [[1, 12, -72]], [[1, 12, -72]]] },
    });
    const equipment = { robe, headgear: [] };

    expect(composePaperdollLayers(body, undefined, equipment, 'idle', 2, 0))
      .toMatchObject([{ role: 'robe', dx: 1, dy: -3 }, { role: 'body' }]);
    for (const direction of [2, 3]) {
      expect(composePaperdollLayers(body, undefined, equipment, 'ready', direction, 0))
        .toMatchObject([{ role: 'body' }, { role: 'robe', dx: -1, dy: -5 }]);
    }
  });

  it.each(['attack', 'attack2', 'attack3', 'cast'])('%s 時背飾保持起始姿勢並跟隨原造型或個人服裝的身體錨點', (action) => {
    const fixedBody = makeAsset(0, 0, {
      [action]: { delay: 100, dirs: [[[0, 5, -60], [0, 5, -60]]] },
    });
    const movingBody = makeAsset(0, 0, {
      [action]: { delay: 100, dirs: [[[0, 5, -60], [1, 21, -41]]] },
    });
    const robe = makeAsset(0, 0, {
      [action]: { delay: 100, dirs: [[[0, 4, -58], [1, 21, -41]]] },
    });
    const equipment = { robe, headgear: [], weapon: robe };

    expect(composePaperdollLayers({ ...fixedBody, personalOutfit: true }, undefined, equipment, action, 0, 1))
      .toMatchObject([
        { role: 'robe', entry: [0, 4, -58], dx: 1, dy: -2 },
        { role: 'body', entry: [0, 5, -60] },
        { role: 'weapon', entry: [1, 21, -41] },
      ]);
    for (const body of [movingBody, { ...movingBody, personalOutfit: true }]) {
      expect(composePaperdollLayers(body, undefined, equipment, action, 0, 1)).toMatchObject([
        { role: 'robe', entry: [0, 4, -58], dx: 17, dy: 17 },
        { role: 'body', entry: [1, 21, -41] },
        { role: 'weapon', entry: [1, 21, -41] },
      ]);
    }
  });

  it('合成圖層時正確計算頭部錨點偏移並依方向排序盾牌與手推車', () => {
    const body = makeAsset(10, 20);
    const head = makeAsset(4, 15);
    const headgear = makeAsset(2, 10);
    const weapon = makeAsset(0, 0);
    const shield = makeAsset(0, 0);
    const cart = makeAsset(0, 0);

    // 方向 0（面向正面）：cart(1) -> body(2) -> head(3) -> headgear0(4) -> weapon(7) -> shield(8)
    const frontLayers = composePaperdollLayers(
      body,
      head,
      { headgear: [headgear], weapon, shield, cart },
      'idle',
      0,
      0,
    );
    expect(frontLayers.map((layer) => layer.role)).toEqual([
      'cart',
      'body',
      'head',
      'headgear0',
      'weapon',
      'shield',
    ]);
    const headLayer = frontLayers.find((layer) => layer.role === 'head');
    expect(headLayer?.dx).toBe(6);
    expect(headLayer?.dy).toBe(5);

    // 方向 4（背面）：shield(1.5) 在 body(2) 後方，cart(9) 在最前方
    const backLayers = composePaperdollLayers(
      body,
      head,
      { headgear: [], weapon, shield, cart },
      'idle',
      4,
      0,
    );
    expect(backLayers.map((layer) => layer.role)).toEqual([
      'shield',
      'body',
      'head',
      'weapon',
      'cart',
    ]);
  });

  it('獵鷹以動作的頭部錨點對齊，依八方向排序並獨立切換影格', () => {
    const body = makeAsset(10, 20, {
      walk: { delay: 120, dirs: Array.from({ length: 8 }, () => [[0, 10, 20], [1, 12, 24]]) },
    });
    const bird = makeAsset(0, 0, {
      perch: { delay: 100, dirs: Array.from({ length: 8 }, () => [[0, 3, 6], [1, 3, 6]]) },
    });
    for (let dir = 0; dir < 8; dir++) {
      const layers = composePaperdollLayers(body, undefined, undefined, 'walk', dir, 1, { asset: bird, elapsedMs: 100 });
      expect(layers.map(({ role }) => role)).toEqual(dir >= 5 ? ['falcon', 'body'] : ['body', 'falcon']);
      expect(layers.find(({ role }) => role === 'falcon')).toMatchObject({ entry: [1, 3, 6], dx: 9, dy: 18 });
    }
    expect(composePaperdollLayers(body, undefined, undefined, 'walk', 0, 1).map(({ role }) => role)).toEqual(['body']);
  });

  it('依武器類型與可用影格選擇攻擊動作，idle 固定第 0 影格', () => {
    const spearWeapon = makeAsset(0, 0, {
      attack2: { delay: 100, dirs: [[1]] },
      attack3: { delay: 100, dirs: [[0]] },
    });
    expect(selectEquipmentAttackAction({ headgear: [], weapon: spearWeapon, weaponType: 'two_hand_spear' })).toBe('attack3');
    expect(selectEquipmentAttackAction({ headgear: [], weapon: spearWeapon, weaponType: 'spear' })).toBe('attack3');
    expect(selectEquipmentAttackAction({ headgear: [], weapon: spearWeapon, weaponType: 'sword' })).toBe('attack2');
    expect(selectEquipmentAttackAction(undefined)).toBe('attack');

    const walkSprite = makeSpriteData(0, 0);
    expect(getSpriteFrameEntry(walkSprite, 'walk', 0, 1)?.[0]).toBe(1);
    expect(getSpriteFrameEntry(walkSprite, 'idle', 0, 5)?.[0]).toBe(0);
  });
});
