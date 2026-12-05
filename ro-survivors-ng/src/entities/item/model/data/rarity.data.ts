/**
 * 裝備欄位、稀有度、階級、詞綴與聖物常數資料。
 * 來源：ro-survivors-frontend-2026-12-02/build/soul_linker-JI7_ZzFw.js
 * 識別名稱：IO (bU), HO, jO, cm (bs), NO, GO, Wb (bq), CX (dn), dm, Nu, S8, k1, jw, M8, C8, ey, z0, A8, Gu
 */

import type {
  EquipmentSlotDefinition,
  ItemTierDefinition,
  LegacyAffixStat,
  PrimaryAffixStat,
  RarityDefinition,
  SecondaryAffixStat,
} from '../types';

/** 角色 10 個裝備欄位（對應 bundle IO / bU） */
export const EQUIPMENT_SLOTS: readonly EquipmentSlotDefinition[] = [
  { id: 'head_top', name: "Cabeza (arriba)", gear: 'head_top' },
  { id: 'head_mid', name: "Cabeza (medio)", gear: 'head_mid' },
  { id: 'head_low', name: "Cabeza (abajo)", gear: 'head_low' },
  { id: 'armor', name: "Armadura", gear: 'armor' },
  { id: 'weapon', name: "Arma", gear: 'weapon' },
  { id: 'shield', name: "Escudo", gear: 'shield' },
  { id: 'garment', name: "Capa", gear: 'garment' },
  { id: 'shoes', name: "Calzado", gear: 'shoes' },
  { id: 'acc1', name: "Accesorio", gear: 'acc' },
  { id: 'acc2', name: "Accesorio", gear: 'acc' },
];

/** 雙手武器類型清單（韓文原鍵名，對應 bundle HO） */
export const TWO_HANDED_WEAPON_TYPES: ReadonlySet<string> = new Set([
  '양손검',
  '양손창',
  '양손도끼',
  '활',
  '권총',
  '라이플',
  '샷건',
  '수리검',
  '카타르',
]);

/** 可洗出貫穿詞綴的武器類型（對應 bundle jO） */
export const PIERCE_ELIGIBLE_WEAPON_TYPES: ReadonlySet<string> = new Set([
  '활',
  '권총',
  '라이플',
  '샷건',
  '수리검',
  '롯드',
  '악기',
]);

/** 6 階裝備稀有度定義（0=普通 .. 4=傳說, 5=聖物，對應 bundle cm / bs） */
export const RARITIES: readonly RarityDefinition[] = [
  {
    index: 0,
    name: "Común",
    nameF: "Común",
    cls: 'r0',
    color: 0xf2f2f2,
    hex: '#f2f2f2',
    mult: 1,
    baseMult: 1,
    weight: 55,
  },
  {
    index: 1,
    name: "Poco común",
    nameF: "Poco común",
    cls: 'r1',
    color: 0x3ddc9a,
    hex: '#3ddc9a',
    mult: 1.25,
    baseMult: 1.05,
    weight: 25,
  },
  {
    index: 2,
    name: "Raro",
    nameF: "Rara",
    cls: 'r2',
    color: 0x2f7bbf,
    hex: '#2f7bbf',
    mult: 1.5,
    baseMult: 1.1,
    weight: 13,
  },
  {
    index: 3,
    name: "Épico",
    nameF: "Épica",
    cls: 'r3',
    color: 0xa041df,
    hex: '#a041df',
    mult: 2,
    baseMult: 1.15,
    weight: 6.6,
  },
  {
    index: 4,
    name: "Legendario",
    nameF: "Legendaria",
    cls: 'r4',
    color: 0xff9b2e,
    hex: '#ff9b2e',
    mult: 3,
    baseMult: 1.2,
    weight: 1.5,
  },
  {
    index: 5,
    name: "Relic",
    nameF: "Relic",
    cls: 'r5',
    color: 0xe0363f,
    hex: '#e0363f',
    mult: 3,
    baseMult: 1.2,
    weight: 0,
  },
];

/** 武器卡片插槽數（依稀有度 0..5，對應 bundle NO） */
export const WEAPON_CARD_SLOTS_BY_RARITY: readonly number[] = [0, 1, 2, 3, 4, 4];

/** 非武器裝備卡片插槽數（依稀有度 0..5，對應 bundle GO） */
export const ARMOR_CARD_SLOTS_BY_RARITY: readonly number[] = [0, 0, 1, 1, 2, 2];

/** 裝備階級倍率表（Tier 1..3，對應 bundle Wb / bq） */
export const ITEM_TIERS: readonly ItemTierDefinition[] = [
  { tier: 1, mult: 1, weaponMult: 1 },
  { tier: 2, mult: 2, weaponMult: 1.1 },
  { tier: 3, mult: 3, weaponMult: 1.1 ** 2 },
];

/** 武器基礎傷害區間 [min, max]（對應 bundle CX / dn） */
export const WEAPON_BASE_DAMAGE_RANGE: readonly [number, number] = [25, 45];

/** 6 件聖物（Relic）裝備 ID 集合（對應 bundle dm） */
export const RELIC_ITEM_IDS: ReadonlySet<number> = new Set([1413, 1530, 2357, 2410, 2629, 2630]);

/** 主屬性詞綴定義與英文後綴（對應 bundle Nu） */
export const PRIMARY_AFFIXES: Readonly<
  Record<PrimaryAffixStat, { readonly stat: string; readonly suffix: string; readonly label: string }>
> = {
  str: { stat: 'str', suffix: 'of Strength', label: '力量' },
  agi: { stat: 'agi', suffix: 'of Agility', label: '敏捷' },
  vit: { stat: 'vit', suffix: 'of Vitality', label: '體質' },
  int: { stat: 'int', suffix: 'of Intelligence', label: '智力' },
  dex: { stat: 'dex', suffix: 'of Dexterity', label: '靈巧' },
  luk: { stat: 'luk', suffix: 'of Luck', label: '幸運' },
};

/** 主屬性詞綴基礎數值（每階乘以 tier.mult，對應 bundle S8） */
export const PRIMARY_AFFIX_BASE_VALUE = 1;

/** 副屬性詞綴定義（對應 bundle k1） */
export const SECONDARY_AFFIXES: Readonly<
  Record<SecondaryAffixStat, { readonly stat: string; readonly base: number; readonly label: string }>
> = {
  crit: { stat: 'critChance', base: 0.01, label: '爆擊' },
  pierce: { stat: 'pierceChance', base: 0.01, label: '貫穿機率' },
  cd: { stat: 'haste', base: 0.01, label: '冷卻縮減' },
  area: { stat: 'areaMult', base: 0.01, label: '範圍' },
  hp: { stat: 'maxHp', base: 5, label: '最大 HP' },
  armor: { stat: 'armor', base: 0.4, label: '護甲' },
  spd: { stat: 'speedMult', base: 0.01, label: '移動速度' },
  flee: { stat: 'flee', base: 0.01, label: '迴避' },
  discovery: { stat: 'discovery', base: 0.03, label: '尋寶率' },
};

/** 舊版相容詞綴到角色屬性的映射（對應 bundle C8；pickup 以基礎半徑 130 計算增量） */
export const LEGACY_AFFIX_STAT_MAP: Readonly<
  Record<LegacyAffixStat, { readonly stat: string; readonly scale: number }>
> = {
  dmg: { stat: 'damageMult', scale: 1 },
  cast: { stat: 'castHaste', scale: 1 },
  regen: { stat: 'regen', scale: 1 },
  pickup: { stat: 'pickupRadius', scale: 130 },
  exp: { stat: 'expMult', scale: 1 },
  zeny: { stat: 'zenyMult', scale: 1 },
  dodge: { stat: 'flee', scale: 1 },
};

/** 進攻副詞綴池（對應 bundle jw） */
export const OFFENSIVE_AFFIX_POOL: readonly SecondaryAffixStat[] = ['crit', 'cd', 'area'];

/** 防禦／功能副詞綴池（對應 bundle M8） */
export const DEFENSIVE_AFFIX_POOL: readonly SecondaryAffixStat[] = [
  'hp',
  'armor',
  'spd',
  'flee',
  'discovery',
];

/**
 * 各稀有度對應的隨機詞綴槽位模板（對應 bundle ey）。
 * 1 / 2 = 主屬性詞綴；3 = 進攻副詞綴；4 = 防禦副詞綴。
 * 品質 >= 4（傳說／聖物）額外附帶一條技能或普攻傷害詞綴。
 */
export const AFFIX_SLOTS_BY_RARITY: readonly (readonly number[])[] = [
  [],
  [1],
  [1, 3],
  [1, 2, 3, 4],
  [1, 2, 3, 4],
  [1, 2, 3, 4],
];

/** 傳說技能傷害詞綴數值區間（對應 bundle z0） */
export const SKILL_AFFIX_DAMAGE_RANGE: readonly [number, number] = [0.1, 0.2];

/** 普攻傷害詞綴基礎倍率（對應 bundle A8） */
export const BASIC_AFFIX_BASE_VALUE = 0.05;

/** 普攻詞綴識別字（對應 bundle Gu / CL） */
export const BASIC_ATTACK_SKILL_ID = 'basic';
