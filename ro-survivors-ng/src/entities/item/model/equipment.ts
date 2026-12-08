import data from '../data/equipment.data.json';
import type { z } from 'zod';
import type schema from './equipment.schema';
import legacySources from '../../../../public/locales/en-us/equipment.json';
import { restoreCatalogSource } from '@shared/lib/i18n';

/** 建置時驗證的靜態資料型別。 */
type Catalog = z.infer<typeof schema>['catalog'];

const catalog = restoreCatalogSource(data.catalog as unknown as Catalog, 'equipment', legacySources);

export const EQUIPMENT_CATALOG = catalog.EQUIPMENT_CATALOG;
export const RARE_IMPLICIT_DEFINITIONS = catalog.RARE_IMPLICIT_DEFINITIONS;
export const RARE_IMPLICIT_MAP = catalog.RARE_IMPLICIT_MAP;
