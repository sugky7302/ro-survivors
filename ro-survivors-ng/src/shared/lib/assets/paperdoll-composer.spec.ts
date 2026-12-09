import {
  composePaperdollLayers,
  getSpriteFrameEntry,
  resolveEquipmentSpritePaths,
  selectEquipmentAttackAction,
  type AssetManifest,
  type SpriteAsset,
  type SpriteData,
} from './index';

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
          단검_검: 'parts/equip/wpn_assassin_m_dagger_sword.json',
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
  it('解析刺客雙持、頭飾由下而上與手推車路徑', () => {
    const paths = resolveEquipmentSpritePaths(TEST_MANIFEST, {
      bodyKey: 'assassin',
      gender: 'm',
      headLow: 2201,
      headTop: 2205,
      weapon: 1101,
      offhand: 1201,
      cart: 1,
      weaponTypes: { '1101': '검', '1201': '단검' },
    });

    // 即使主手劍副手短劍，仍依 ['단검', '검', '도끼'] 排序對應雙持圖資
    expect(paths.weapon).toBe('parts/equip/wpn_assassin_m_dagger_sword.json');
    expect(paths.headgear).toEqual([
      'parts/equip/acc_2201_m.json',
      'parts/equip/acc_2205_m.json',
    ]);
    expect(paths.cart).toBe('parts/cart/cart1.json');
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
      attack3: { delay: 100, dirs: [[0]] },
    });
    expect(selectEquipmentAttackAction({ headgear: [], weapon: spearWeapon, weaponType: '양손창' })).toBe('attack3');
    expect(selectEquipmentAttackAction(undefined)).toBe('attack');

    const walkSprite = makeSpriteData(0, 0);
    expect(getSpriteFrameEntry(walkSprite, 'walk', 0, 1)?.[0]).toBe(1);
    expect(getSpriteFrameEntry(walkSprite, 'idle', 0, 5)?.[0]).toBe(0);
  });
});
