import type { WeaponType } from './item-identifiers';
import data from './data/rarity.data.json';
import type { z } from 'zod';
import type schema from './rarity.schema';
import type { RarityDefinition } from './rarity.schema';

/** 建置時驗證的靜態資料型別。 */
type Catalog = z.infer<typeof schema>['catalog'];

const catalog = data.catalog as unknown as Catalog;

export const EQUIPMENT_SLOTS = catalog.EQUIPMENT_SLOTS;
export const TWO_HANDED_WEAPON_TYPES: ReadonlySet<WeaponType> = new Set(catalog.TWO_HANDED_WEAPON_TYPES);
export const PIERCE_ELIGIBLE_WEAPON_TYPES: ReadonlySet<WeaponType> = new Set(catalog.PIERCE_ELIGIBLE_WEAPON_TYPES);
export const RARITIES: readonly RarityDefinition[] = catalog.RARITIES;
export const WEAPON_CARD_SLOTS_BY_RARITY = catalog.WEAPON_CARD_SLOTS_BY_RARITY;
export const ARMOR_CARD_SLOTS_BY_RARITY = catalog.ARMOR_CARD_SLOTS_BY_RARITY;
export const ITEM_TIERS = catalog.ITEM_TIERS;
export const WEAPON_BASE_DAMAGE_RANGE = catalog.WEAPON_BASE_DAMAGE_RANGE;
export const RELIC_ITEM_IDS: ReadonlySet<number> = new Set(catalog.RELIC_ITEM_IDS);
export const PRIMARY_AFFIXES = catalog.PRIMARY_AFFIXES;
export const PRIMARY_AFFIX_BASE_VALUE = catalog.PRIMARY_AFFIX_BASE_VALUE;
export const SECONDARY_AFFIXES = catalog.SECONDARY_AFFIXES;
export const LEGACY_AFFIX_STAT_MAP = catalog.LEGACY_AFFIX_STAT_MAP;
export const OFFENSIVE_AFFIX_POOL = catalog.OFFENSIVE_AFFIX_POOL;
export const DEFENSIVE_AFFIX_POOL = catalog.DEFENSIVE_AFFIX_POOL;
export const AFFIX_SLOTS_BY_RARITY = catalog.AFFIX_SLOTS_BY_RARITY;
export const SKILL_AFFIX_DAMAGE_RANGE = catalog.SKILL_AFFIX_DAMAGE_RANGE;
export const BASIC_AFFIX_BASE_VALUE = catalog.BASIC_AFFIX_BASE_VALUE;
export const BASIC_ATTACK_SKILL_ID = catalog.BASIC_ATTACK_SKILL_ID;


/** 依稀有度選取資料列。超出範圍時使用邊界，無法判定時退回第一筆。 */
export function rarityPosition(quality: number): number {
  const position = Math.max(0, Math.min(RARITIES.length - 1, Math.trunc(quality)));
  return Number.isNaN(position) ? 0 : position;
}

/** 供基礎數值與掉落計算查詢稀有度，不附加介面色碼。 */
export function getRarityByIndex(quality = 0): RarityDefinition {
  return RARITIES[rarityPosition(quality)];
}
