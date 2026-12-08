import data from '../data/inventory-options.data.json';
import type { z } from 'zod';
import type schema from './inventory-options.schema';
import legacySources from '../../../../public/locales/en-us/equipment.json';
import { restoreCatalogSource } from '@shared/lib/i18n';

/** 建置時驗證的靜態資料型別。 */
type Catalog = z.infer<typeof schema>['catalog'];

const catalog = restoreCatalogSource(data.catalog as unknown as Catalog, 'equipment', legacySources);

export const INVENTORY_CATEGORIES = catalog.INVENTORY_CATEGORIES;
export const INVENTORY_SORT_OPTIONS = catalog.INVENTORY_SORT_OPTIONS;
export const ORE_IDS = catalog.ORE_IDS;
export const FESTIVAL_FRAGMENT_IDS = catalog.FESTIVAL_FRAGMENT_IDS;
export const LEGACY_STARTER_ITEM_IDS = catalog.LEGACY_STARTER_ITEM_IDS;
