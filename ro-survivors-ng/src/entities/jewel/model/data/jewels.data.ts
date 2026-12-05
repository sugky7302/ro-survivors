/**
 * 寶石完整靜態資料：5 色定義、插槽規則、18 條品質數值曲線、6 職業技能池、分解粉塵、打造費用與品質機率。
 * 來源：ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js
 * 識別名稱：bd, h_, fw, hy, Ti, Gr, Ul, Tr, Ar, A5, L5, g_, Vl, _s, py, b_, y_, yw
 */

import type {
  FixedJewelStatKey,
  JewelBaseJobId,
  JewelColor,
  JewelColorMeta,
  JewelSkillSpec,
  JewelUtilityKind,
} from '../types';

/** 5 種寶石顏色順序（對應 bundle bd） */
export const JEWEL_COLORS: readonly JewelColor[] = ['g', 'r', 'y', 'o', 'b'];

/** 寶石開孔最低裝備階級（Tier 3，對應 bundle L5） */
export const JEWEL_MIN_ITEM_TIER = 3;

/** 裝備獲得雙寶石孔的最低品質（聖物品質 5，對應 bundle g_） */
export const JEWEL_DOUBLE_SOCKET_MIN_QUALITY = 5;

/** 雙手武器上的寶石效果倍率（對應 bundle Vl） */
export const JEWEL_TWO_HANDED_MULTIPLIER = 2;

/** 簡易模式下，tier 3 頭目與小頭目掉落綠寶石的機率（對應 main bundle Kl=.33）。 */
export const JEWEL_EASY_MODE_DROP_CHANCE = 0.33;

/** 普攻紅／黃寶石鍵值前綴（對應 bundle Ti） */
export const JEWEL_BASIC_SKILL_PREFIX = 'basic';

/** 5 色寶石完整中繼資料（對應 bundle _s, py, h_, b_） */
export const JEWEL_COLOR_META: Readonly<Record<JewelColor, JewelColorMeta>> = {
  g: {
    color: 'g',
    name: '祖母綠',
    colorLabel: '綠色',
    icon: 'jewel_g',
    css: '#3ddc5a',
    allowedSlots: null,
    description: '主屬性 · 任何部位皆可鑲嵌',
  },
  r: {
    color: 'r',
    name: '紅寶石',
    colorLabel: '紅色',
    icon: 'jewel_r',
    css: '#e8434a',
    allowedSlots: ['weapon', 'shield'],
    description: '單一技能傷害 · 武器與盾牌',
  },
  y: {
    color: 'y',
    name: '黃水晶',
    colorLabel: '黃色',
    icon: 'jewel_y',
    css: '#e0b21a',
    allowedSlots: ['acc'],
    description: '單一技能機能 · 飾品',
  },
  o: {
    color: 'o',
    name: '黃玉',
    colorLabel: '橘色',
    icon: 'jewel_o',
    css: '#ff9a2e',
    allowedSlots: ['head_top', 'head_mid', 'head_low'],
    description: '攻擊副屬性 · 頭飾',
  },
  b: {
    color: 'b',
    name: '海藍寶',
    colorLabel: '藍色',
    icon: 'jewel_b',
    css: '#3aa8e8',
    allowedSlots: ['armor', 'garment', 'shoes'],
    description: '防禦屬性 · 護甲、披肩與鞋子',
  },
};

/** 綠／橘／藍三色寶石的固定屬性池（對應 bundle fw） */
export const JEWEL_FIXED_STATS: Readonly<Record<'g' | 'o' | 'b', readonly FixedJewelStatKey[]>> = {
  g: ['str', 'agi', 'vit', 'int', 'dex', 'luk'],
  o: ['crit', 'cd', 'area', 'critDmg'],
  b: ['hp', 'regen', 'dr'],
};

/** 固定屬性鍵值對應角色屬性表欄位名（對應 bundle bc） */
export const JEWEL_FIXED_STAT_TO_PLAYER_STAT: Readonly<Record<FixedJewelStatKey, string>> = {
  str: 'str',
  agi: 'agi',
  vit: 'vit',
  int: 'int',
  dex: 'dex',
  luk: 'luk',
  crit: 'critChance',
  cd: 'haste',
  area: 'areaMult',
  critDmg: 'critMult',
  hp: 'maxHp',
  regen: 'regen',
  dr: 'damageReduction',
};

/** 固定屬性正體中文名稱（對應 bundle y_） */
export const JEWEL_FIXED_STAT_LABELS: Readonly<Record<FixedJewelStatKey, string>> = {
  str: 'STR',
  agi: 'AGI',
  vit: 'VIT',
  int: 'INT',
  dex: 'DEX',
  luk: 'LUK',
  crit: '爆擊',
  cd: '冷卻縮減',
  area: '範圍',
  critDmg: '爆擊傷害',
  hp: '最大 HP',
  regen: 'HP 回復',
  dr: '傷害減免',
};

/** 黃寶石機能代碼對應名稱（對應 bundle yw） */
export const JEWEL_UTILITY_LABELS: Readonly<Record<JewelUtilityKind, string>> = {
  haste: '冷卻縮減',
  area: '範圍',
  reach: '距離',
  pierce: '貫穿',
};

/** 寶石品質 0..4 數值曲線表（對應 bundle hy） */
export const JEWEL_VALUE_CURVES: Readonly<Record<string, readonly [number, number, number, number, number]>> = {
  str: [1, 2, 3, 4, 5],
  agi: [1, 2, 3, 4, 5],
  vit: [1, 2, 3, 4, 5],
  int: [1, 2, 3, 4, 5],
  dex: [1, 2, 3, 4, 5],
  luk: [1, 2, 3, 4, 5],
  crit: [0.01, 0.015, 0.02, 0.025, 0.03],
  cd: [0.02, 0.025, 0.03, 0.04, 0.06],
  area: [0.03, 0.04, 0.05, 0.06, 0.09],
  critDmg: [0.05, 0.06, 0.075, 0.1, 0.15],
  hp: [15, 19, 23, 30, 45],
  regen: [0.5, 0.6, 0.75, 1, 1.5],
  dr: [0.005, 0.0075, 0.01, 0.0125, 0.015],
  dmg: [0.04, 0.05, 0.06, 0.08, 0.12],
  'u:haste': [0.04, 0.05, 0.06, 0.08, 0.12],
  'u:area': [0.05, 0.06, 0.08, 0.1, 0.15],
  'u:reach': [0.05, 0.06, 0.08, 0.1, 0.15],
  'u:pierce': [0.01, 0.02, 0.03, 0.04, 0.05],
};

function spec(dmg: boolean, ...extraUtils: JewelUtilityKind[]): JewelSkillSpec {
  return { dmg, utils: ['haste', ...extraUtils] };
}

function specWithLegacyPierce(dmg: boolean, ...extraUtils: JewelUtilityKind[]): JewelSkillSpec {
  return { dmg, utils: ['haste', ...extraUtils], legacy: ['pierce'] };
}

/** 6 大基礎職業的紅／黃技能寶石資格表（對應 bundle Gr，共 54 個技能條目） */
export const JEWEL_SKILL_TABLE: Readonly<
  Record<JewelBaseJobId, Readonly<Record<string, JewelSkillSpec>>>
> = {
  swordsman: {
    basic: spec(true, 'reach'),
    bash: spec(true, 'reach'),
    magnum: spec(true, 'area'),
    sword_dance: spec(true, 'area'),
    provoke: spec(false, 'area'),
    demoralizing_shout: spec(true, 'area'),
    shield_bash: specWithLegacyPierce(true),
    endure: spec(false),
    hp_recovery: spec(false),
  },
  mage: {
    basic: spec(true, 'pierce'),
    napalm: spec(true, 'area'),
    fire_wall: spec(true, 'area'),
    thunderstorm: spec(true, 'area'),
    firebolt: spec(true),
    coldbolt: spec(true),
    lightning: spec(true),
    soul_strike: spec(true),
    frost_diver: spec(false),
    sight: spec(true),
  },
  archer: {
    basic: spec(true, 'pierce'),
    double_strafe: spec(true, 'pierce'),
    arrow_repel: specWithLegacyPierce(true),
    retreat: spec(true, 'pierce'),
    arrow_shower: spec(true, 'area'),
    arrow_rain: spec(true, 'area'),
    fire_arrow: spec(true, 'area'),
    arcane_shot: spec(true),
    concentration: spec(false),
  },
  acolyte: {
    basic: spec(true, 'reach', 'pierce'),
    holy_smite: spec(true, 'reach'),
    heal: spec(true, 'area'),
    decrease_agi: spec(false, 'area'),
    signum_crucis: spec(true, 'area'),
    aqua_benedicta: spec(true, 'area'),
    holy_light: spec(true),
    ruwach: spec(true),
    blessing: spec(false),
  },
  thief: {
    basic: spec(true, 'reach'),
    envenom: spec(true, 'reach'),
    sand_attack: spec(true, 'area', 'reach'),
    poison_bomb: spec(true, 'area', 'reach'),
    fan_of_knives: spec(true, 'area'),
    caltrops: spec(true, 'area'),
    throw_stone: spec(true, 'pierce'),
    shadowstep: spec(false),
    hiding: spec(false),
  },
  merchant: {
    basic: spec(true, 'reach'),
    mammonite: spec(true, 'reach'),
    cart_revolution: spec(true, 'area', 'reach'),
    cart_rush: spec(true, 'area', 'reach'),
    zeny_rain: spec(true, 'area'),
    vending: spec(true, 'area'),
    crazy_uproar: spec(false),
    enlarge_weight: spec(false),
  },
};

/** 各品質分解所得寶石粉塵數量（品質 0..4，對應 bundle Ul） */
export const JEWEL_BREAK_DUST: readonly [number, number, number, number, number] = [
  20, 40, 70, 100, 160,
];

/** 打造一顆寶石所需粉塵（對應 bundle Tr） */
export const JEWEL_CRAFT_DUST_COST = 100;

/** 打造一顆寶石所需卡普拉點數（對應 bundle Ar） */
export const JEWEL_CRAFT_KAFRA_COST = 1000;

/** 打造寶石品質權重百分比（總和 100，對應 bundle A5） */
export const JEWEL_CRAFT_QUALITY_ODDS: readonly [number, number, number, number, number] = [
  35, 30, 20, 11.5, 3.5,
];
