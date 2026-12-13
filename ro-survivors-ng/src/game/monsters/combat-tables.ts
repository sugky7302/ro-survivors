/**
 * RO 擴充內容 E1 戰鬥倍率純規則：
 * 1. 屬性相剋表（`ELEMENT_TABLE` / `elementMultiplier`）：
 *    來源：RO 韓版／台版（twRO 2022-07-05 實裝、iRO 2024-08 同步）官方「新屬性相剋表」
 *    （對齊天野幻境 roidv.com 與 rAthena Renewal 規格，防禦屬性等級 1–4，最低為 0% 無負傷補血）。
 * 2. 武器體型修正表（`WEAPON_SIZE_TABLE` / `sizeMultiplier`）：
 *    來源：天野幻境 roidv.com `/size`（2026-12-07 核對，見 docs/content-expansion/PLAN.md 第 5 節）。
 */
import { WeaponType } from '../items/item-identifiers';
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
  WeaponType.Dagger,
  WeaponType.Sword,
  WeaponType.TwoHandSword,
  WeaponType.Spear,
  WeaponType.TwoHandSpear,
  WeaponType.Axe,
  WeaponType.TwoHandAxe,
  WeaponType.Staff,
  WeaponType.TwoHandStaff,
  WeaponType.Katar,
  WeaponType.Mace,
  WeaponType.Bow,
  WeaponType.Book,
  WeaponType.Knuckle,
  WeaponType.Instrument,
  WeaponType.Whip,
  'gun',
  WeaponType.Shuriken,
] as const;

/** 表示武器在體型修正表中的查詢分類。 */
export type WeaponSizeCategory = (typeof WEAPON_SIZE_CATEGORIES)[number];

/** 武器體型修正表（來源：roidv `/size`，2026-12-07 核對）。 */
export const WEAPON_SIZE_TABLE: Readonly<Record<WeaponSizeCategory, Readonly<Record<MonsterSize, number>>>> = {
  unarmed: { small: 1, medium: 1, large: 1 },
  [WeaponType.Dagger]: { small: 1, medium: 0.75, large: 0.5 },
  [WeaponType.Sword]: { small: 0.75, medium: 1, large: 0.75 },
  [WeaponType.TwoHandSword]: { small: 0.75, medium: 0.75, large: 1 },
  [WeaponType.Spear]: { small: 0.75, medium: 0.75, large: 1 },
  [WeaponType.TwoHandSpear]: { small: 0.75, medium: 0.75, large: 1 },
  [WeaponType.Axe]: { small: 0.5, medium: 0.75, large: 1 },
  [WeaponType.TwoHandAxe]: { small: 0.5, medium: 0.75, large: 1 },
  [WeaponType.Staff]: { small: 1, medium: 1, large: 1 },
  [WeaponType.TwoHandStaff]: { small: 1, medium: 1, large: 1 },
  [WeaponType.Katar]: { small: 0.75, medium: 1, large: 0.75 },
  [WeaponType.Mace]: { small: 0.75, medium: 1, large: 1 },
  [WeaponType.Bow]: { small: 1, medium: 1, large: 0.75 },
  [WeaponType.Book]: { small: 1, medium: 1, large: 0.5 },
  [WeaponType.Knuckle]: { small: 1, medium: 1, large: 0.75 },
  [WeaponType.Instrument]: { small: 0.75, medium: 1, large: 0.75 },
  [WeaponType.Whip]: { small: 0.75, medium: 1, large: 0.75 },
  gun: { small: 1, medium: 1, large: 1 },
  [WeaponType.Shuriken]: { small: 0.75, medium: 0.75, large: 1 },
};

/** 保留物品的武器種類。只有體型表將三種槍械合併為同一欄。 */
function sizeCategory(type: WeaponType): WeaponSizeCategory {
  if (type === WeaponType.Pistol || type === WeaponType.Rifle || type === WeaponType.Shotgun) return 'gun';
  return type;
}

/** 供圖鑑及戰鬥查詢武器所屬的體型欄位。空字串代表空手。 */
export const WEAPON_WTYPE_TO_SIZE_CATEGORY: Readonly<Record<WeaponType | '', WeaponSizeCategory>> = {
  '': 'unarmed',
  ...Object.fromEntries(Object.values(WeaponType).map((type) => [type, sizeCategory(type)])) as Record<WeaponType, WeaponSizeCategory>,
};

/** 接受物品類型或體型表的分類鍵。缺值或未知鍵一律使用空手倍率。 */
export function resolveWeaponSizeCategory(weaponType: string | null | undefined): WeaponSizeCategory {
  if (!weaponType) return 'unarmed';
  if (Object.hasOwn(WEAPON_SIZE_TABLE, weaponType)) return weaponType as WeaponSizeCategory;
  return Object.hasOwn(WEAPON_WTYPE_TO_SIZE_CATEGORY, weaponType)
    ? WEAPON_WTYPE_TO_SIZE_CATEGORY[weaponType as WeaponType] : 'unarmed';
}

/** 查詢武器對目標體型的傷害修正倍率（0.5 / 0.75 / 1.0）。 */
export function sizeMultiplier(
  weaponType: string | null | undefined,
  size: MonsterSize,
): number {
  const category = resolveWeaponSizeCategory(weaponType);
  return WEAPON_SIZE_TABLE[category][size];
}
