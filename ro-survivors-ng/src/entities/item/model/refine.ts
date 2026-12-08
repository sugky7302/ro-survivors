import data from '../data/refine.data.json';
import type { z } from 'zod';
import type schema from './refine.schema';
import legacySources from '../../../../public/locales/en-us/equipment.json';
import { restoreCatalogSource } from '@shared/lib/i18n';

/** 建置時驗證的靜態資料型別。 */
type Catalog = z.infer<typeof schema>['catalog'];

const catalog = restoreCatalogSource(data.catalog as unknown as Catalog, 'equipment', legacySources);

export const MAX_REFINE_LEVEL = catalog.MAX_REFINE_LEVEL;
export const REFINE_SUCCESS_RATES = catalog.REFINE_SUCCESS_RATES;
export const SAFE_REFINE_LEVEL = catalog.SAFE_REFINE_LEVEL;
export const REFINE_STAT_STEPS = catalog.REFINE_STAT_STEPS;
export const REFINE_ORE_IDS = catalog.REFINE_ORE_IDS;
export const REFINE_ORE_PRICES = catalog.REFINE_ORE_PRICES;
export const REFINE_ORES = catalog.REFINE_ORES;
export const WEAPON_TYPE_POWER_WEIGHTS = catalog.WEAPON_TYPE_POWER_WEIGHTS;
export const MAGIC_WEAPON_TYPES: ReadonlySet<string> = new Set(catalog.MAGIC_WEAPON_TYPES);
export const MAGIC_WEAPON_ATK_RATIO = catalog.MAGIC_WEAPON_ATK_RATIO;
export const SLOT_BASE_DEF = catalog.SLOT_BASE_DEF;
export const DEF_FORMULA_CONSTANT = catalog.DEF_FORMULA_CONSTANT;
