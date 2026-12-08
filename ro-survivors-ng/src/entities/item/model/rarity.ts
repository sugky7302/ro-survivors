import data from '../data/rarity.data.json';
import type { z } from 'zod';
import type schema from './rarity.schema';
import legacySources from '../../../../public/locales/en-us/equipment.json';
import { restoreCatalogSource } from '@shared/lib/i18n';
import { qualityColors } from '@shared/lib/quality-colors';
import type { RarityDefinition } from './rarity.schema';

/** 建置時驗證的靜態資料型別。 */
type Catalog = z.infer<typeof schema>['catalog'];

const catalog = restoreCatalogSource(data.catalog as unknown as Catalog, 'equipment', legacySources);

export const EQUIPMENT_SLOTS = catalog.EQUIPMENT_SLOTS;
export const TWO_HANDED_WEAPON_TYPES: ReadonlySet<string> = new Set(catalog.TWO_HANDED_WEAPON_TYPES);
export const PIERCE_ELIGIBLE_WEAPON_TYPES: ReadonlySet<string> = new Set(catalog.PIERCE_ELIGIBLE_WEAPON_TYPES);
export const RARITIES: readonly RarityDefinition[] = catalog.RARITIES.map((row) => ({ ...row, ...qualityColors(row.index) }));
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
