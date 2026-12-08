import data from '../data/jewels.data.json';
import type { z } from 'zod';
import type schema from './jewels.schema';
import legacySources from '../../../../public/locales/en-us/equipment.json';
import { restoreCatalogSource } from '@shared/lib/i18n';

/** 建置時驗證的靜態資料型別。 */
type Catalog = z.infer<typeof schema>['catalog'];

const catalog = restoreCatalogSource(data.catalog as unknown as Catalog, 'equipment', legacySources);

export const JEWEL_COLORS = catalog.JEWEL_COLORS;
export const JEWEL_MIN_ITEM_TIER = catalog.JEWEL_MIN_ITEM_TIER;
export const JEWEL_DOUBLE_SOCKET_MIN_QUALITY = catalog.JEWEL_DOUBLE_SOCKET_MIN_QUALITY;
export const JEWEL_TWO_HANDED_MULTIPLIER = catalog.JEWEL_TWO_HANDED_MULTIPLIER;
export const JEWEL_EASY_MODE_DROP_CHANCE = catalog.JEWEL_EASY_MODE_DROP_CHANCE;
export const JEWEL_BASIC_SKILL_PREFIX = catalog.JEWEL_BASIC_SKILL_PREFIX;
export const JEWEL_COLOR_META = catalog.JEWEL_COLOR_META;
export const JEWEL_FIXED_STATS = catalog.JEWEL_FIXED_STATS;
export const JEWEL_FIXED_STAT_TO_PLAYER_STAT = catalog.JEWEL_FIXED_STAT_TO_PLAYER_STAT;
export const JEWEL_FIXED_STAT_LABELS = catalog.JEWEL_FIXED_STAT_LABELS;
export const JEWEL_UTILITY_LABELS = catalog.JEWEL_UTILITY_LABELS;
export const JEWEL_VALUE_CURVES = catalog.JEWEL_VALUE_CURVES;
export const JEWEL_SKILL_TABLE = catalog.JEWEL_SKILL_TABLE;
export const JEWEL_BREAK_DUST = catalog.JEWEL_BREAK_DUST;
export const JEWEL_CRAFT_DUST_COST = catalog.JEWEL_CRAFT_DUST_COST;
export const JEWEL_CRAFT_KAFRA_COST = catalog.JEWEL_CRAFT_KAFRA_COST;
export const JEWEL_CRAFT_QUALITY_ODDS = catalog.JEWEL_CRAFT_QUALITY_ODDS;
