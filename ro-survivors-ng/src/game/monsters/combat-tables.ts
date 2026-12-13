/**
 * RO 擴充內容 E1 戰鬥倍率純規則：
 * 1. 屬性相剋表（`ELEMENT_TABLE` / `elementMultiplier`）：
 *    來源：RO 韓版／台版（twRO 2022-07-05 實裝、iRO 2024-08 同步）官方「新屬性相剋表」
 *    （對齊天野幻境 roidv.com 與 rAthena Renewal 規格，防禦屬性等級 1–4，最低為 0% 無負傷補血）。
 * 2. 武器體型修正表（`WEAPON_SIZE_TABLE` / `sizeMultiplier`）：
 *    來源：天野幻境 roidv.com `/size`（2026-12-07 核對，見 docs/content-expansion/PLAN.md 第 5 節）。
 */
import type { ElementLevel, MonsterElement, MonsterSize } from './monster-attributes';

/** 按防守方屬性等級一至四依序記錄倍率。 */
type LevelMultipliers = readonly [number, number, number, number];

/**
 * 10 × 10 × 4 屬性相剋表：`ELEMENT_TABLE[attack][defense][level - 1]`。
 * 數值為傷害倍率（1.0 = 100%，1.5 = 150%，0 = 免疫）。
 */
export const ELEMENT_TABLE: Readonly<Record<MonsterElement, Readonly<Record<MonsterElement, LevelMultipliers>>>> = {
  neutral: {
    neutral: [1, 1, 1, 1],
    water: [1, 1, 1, 1],
    earth: [1, 1, 1, 1],
    fire: [1, 1, 1, 1],
    wind: [1, 1, 1, 1],
    poison: [1, 1, 1, 1],
    holy: [1, 1, 1, 1],
    shadow: [1, 1, 1, 1],
    ghost: [0.9, 0.7, 0.5, 0],
    undead: [1, 1, 1, 1],
  },
  water: {
    neutral: [1, 1, 1, 1],
    water: [0.25, 0, 0, 0],
    earth: [1, 1, 1, 1],
    fire: [1.5, 1.75, 2, 2],
    wind: [0.9, 0.8, 0.7, 0.6],
    poison: [1.5, 1.5, 1.25, 1.25],
    holy: [1, 1, 1, 1],
    shadow: [1, 1, 1, 1],
    ghost: [1, 1, 1, 1],
    undead: [1, 1, 1, 1],
  },
  earth: {
    neutral: [1, 1, 1, 1],
    water: [1, 1, 1, 1],
    earth: [0.25, 0, 0, 0],
    fire: [0.9, 0.8, 0.7, 0.6],
    wind: [1.5, 1.75, 2, 2],
    poison: [1.5, 1.5, 1.25, 1.25],
    holy: [1, 1, 1, 1],
    shadow: [1, 1, 1, 1],
    ghost: [1, 1, 1, 1],
    undead: [1, 1, 1, 1],
  },
  fire: {
    neutral: [1, 1, 1, 1],
    water: [0.9, 0.8, 0.7, 0.6],
    earth: [1.5, 1.75, 2, 2],
    fire: [0.25, 0, 0, 0],
    wind: [1, 1, 1, 1],
    poison: [1.5, 1.5, 1.25, 1.25],
    holy: [1, 1, 1, 1],
    shadow: [1, 1, 1, 1],
    ghost: [1, 1, 1, 1],
    undead: [1.25, 1.5, 1.75, 2],
  },
  wind: {
    neutral: [1, 1, 1, 1],
    water: [1.5, 1.75, 2, 2],
    earth: [0.9, 0.8, 0.7, 0.6],
    fire: [1, 1, 1, 1],
    wind: [0.25, 0, 0, 0],
    poison: [1.5, 1.5, 1.25, 1.25],
    holy: [1, 1, 1, 1],
    shadow: [1, 1, 1, 1],
    ghost: [1, 1, 1, 1],
    undead: [1, 1, 1, 1],
  },
  poison: {
    neutral: [1, 1, 1, 1],
    water: [1.5, 1.5, 1.25, 1.25],
    earth: [1.5, 1.5, 1.25, 1.25],
    fire: [1.5, 1.5, 1.25, 1.25],
    wind: [1.5, 1.5, 1.25, 1.25],
    poison: [0, 0, 0, 0],
    holy: [0.75, 0.75, 0.5, 0.5],
    shadow: [0.75, 0.75, 0.5, 0.5],
    ghost: [0.75, 0.75, 0.5, 0.5],
    undead: [0.75, 0.5, 0.25, 0],
  },
  holy: {
    neutral: [1, 1, 1, 1],
    water: [1, 1, 1, 1],
    earth: [1, 1, 1, 1],
    fire: [1, 1, 1, 1],
    wind: [1, 1, 1, 1],
    poison: [0.75, 0.75, 0.5, 0.5],
    holy: [0, 0, 0, 0],
    shadow: [1.25, 1.5, 1.75, 2],
    ghost: [1, 1, 1, 1],
    undead: [1.25, 1.5, 1.75, 2],
  },
  shadow: {
    neutral: [1, 1, 1, 1],
    water: [1, 1, 1, 1],
    earth: [1, 1, 1, 1],
    fire: [1, 1, 1, 1],
    wind: [1, 1, 1, 1],
    poison: [0.75, 0.75, 0.5, 0.5],
    holy: [1.25, 1.5, 1.75, 2],
    shadow: [0, 0, 0, 0],
    ghost: [1, 1, 1, 1],
    undead: [0, 0, 0, 0],
  },
  ghost: {
    neutral: [0.9, 0.7, 0.5, 0],
    water: [1, 1, 1, 1],
    earth: [1, 1, 1, 1],
    fire: [1, 1, 1, 1],
    wind: [1, 1, 1, 1],
    poison: [0.75, 0.75, 0.5, 0.5],
    holy: [0.9, 0.8, 0.7, 0.6],
    shadow: [0.9, 0.8, 0.7, 0.6],
    ghost: [1.25, 1.5, 1.75, 2],
    // 新版與舊版表的念對不死都是每級 +25%，所以 Lv4 為 175%；部分轉載的 150% 是 Lv3 的值。
    undead: [1, 1.25, 1.5, 1.75],
  },
  undead: {
    neutral: [1, 1, 1, 1],
    water: [1, 1, 1, 1],
    earth: [1, 1, 1, 1],
    fire: [0.9, 0.8, 0.7, 0.6],
    wind: [1, 1, 1, 1],
    poison: [0.75, 0.5, 0.25, 0],
    holy: [1.25, 1.5, 1.75, 2],
    shadow: [0, 0, 0, 0],
    ghost: [1, 1.25, 1.5, 1.75],
    undead: [0, 0, 0, 0],
  },
};

/**
 * 查詢屬性相剋傷害倍率（攻擊屬性 × 防禦屬性 × 防禦等級 1–4）。
 * 超出 1–4 之等級將自動夾限至 `[1, 4]`。
 */
export function elementMultiplier(
  attack: MonsterElement,
  defense: MonsterElement,
  level: ElementLevel | number = 1,
): number {
  const clampedIndex = Math.max(0, Math.min(3, Math.floor(Number.isFinite(level) ? level : 1) - 1));
  return ELEMENT_TABLE[attack][defense][clampedIndex];
}

/** 武器體型分類（對應 docs/content-expansion/PLAN.md 第 5 節全 19 類）。 */
export const WEAPON_SIZE_CATEGORIES = [
  'unarmed',
  'dagger',
  'sword',
  'two_hand_sword',
  'spear',
  'two_hand_spear',
  'axe',
  'two_hand_axe',
  'staff',
  'two_hand_staff',
  'katar',
  'mace',
  'bow',
  'book',
  'knuckle',
  'instrument',
  'whip',
  'gun',
  'shuriken',
] as const;

/** 表示武器在體型修正表中的查詢分類。 */
export type WeaponSizeCategory = (typeof WEAPON_SIZE_CATEGORIES)[number];

/** 武器體型修正表（來源：roidv `/size`，2026-12-07 核對）。 */
export const WEAPON_SIZE_TABLE: Readonly<Record<WeaponSizeCategory, Readonly<Record<MonsterSize, number>>>> = {
  unarmed: { small: 1, medium: 1, large: 1 },
  dagger: { small: 1, medium: 0.75, large: 0.5 },
  sword: { small: 0.75, medium: 1, large: 0.75 },
  two_hand_sword: { small: 0.75, medium: 0.75, large: 1 },
  spear: { small: 0.75, medium: 0.75, large: 1 },
  two_hand_spear: { small: 0.75, medium: 0.75, large: 1 },
  axe: { small: 0.5, medium: 0.75, large: 1 },
  two_hand_axe: { small: 0.5, medium: 0.75, large: 1 },
  staff: { small: 1, medium: 1, large: 1 },
  two_hand_staff: { small: 1, medium: 1, large: 1 },
  katar: { small: 0.75, medium: 1, large: 0.75 },
  mace: { small: 0.75, medium: 1, large: 1 },
  bow: { small: 1, medium: 1, large: 0.75 },
  book: { small: 1, medium: 1, large: 0.5 },
  knuckle: { small: 1, medium: 1, large: 0.75 },
  instrument: { small: 0.75, medium: 1, large: 0.75 },
  whip: { small: 0.75, medium: 1, large: 0.75 },
  gun: { small: 1, medium: 1, large: 1 },
  shuriken: { small: 0.75, medium: 0.75, large: 1 },
};

/** 將原作裝備資料的韓文 `wtype`（見 `equipment.data.json`）對應至體型修正分類。 */
export const WEAPON_WTYPE_TO_SIZE_CATEGORY: Readonly<Record<string, WeaponSizeCategory>> = {
  '': 'unarmed',
  단검: 'dagger',
  검: 'sword',
  양손검: 'two_hand_sword',
  창: 'spear',
  양손창: 'two_hand_spear',
  도끼: 'axe',
  양손도끼: 'two_hand_axe',
  롯드: 'staff',
  양손지팡이: 'two_hand_staff',
  카타르: 'katar',
  클럽: 'mace',
  활: 'bow',
  책: 'book',
  너클: 'knuckle',
  악기: 'instrument',
  채찍: 'whip',
  권총: 'gun',
  라이플: 'gun',
  샷건: 'gun',
  수리검: 'shuriken',
};

/** 解析武器類型字串（接受英文標準分類鍵或原作韓文 `wtype`，空值回退 `unarmed`）。 */
export function resolveWeaponSizeCategory(
  weaponType: WeaponSizeCategory | string | null | undefined,
): WeaponSizeCategory {
  if (!weaponType) return 'unarmed';
  if (Object.hasOwn(WEAPON_SIZE_TABLE, weaponType)) {
    return weaponType as WeaponSizeCategory;
  }
  return WEAPON_WTYPE_TO_SIZE_CATEGORY[weaponType] ?? 'unarmed';
}

/** 查詢武器對目標體型的傷害修正倍率（0.5 / 0.75 / 1.0）。 */
export function sizeMultiplier(
  weaponType: WeaponSizeCategory | string | null | undefined,
  size: MonsterSize,
): number {
  const category = resolveWeaponSizeCategory(weaponType);
  return WEAPON_SIZE_TABLE[category][size];
}
