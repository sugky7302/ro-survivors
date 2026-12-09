import data from '../data/equipment.data.json';
import type { z } from 'zod';
import type schema from './equipment.schema';

/** 建置時驗證的靜態資料型別。 */
type Catalog = z.infer<typeof schema>['catalog'];

const catalog = data.catalog as unknown as Catalog;

export const EQUIPMENT_CATALOG = catalog.EQUIPMENT_CATALOG;
export const RARE_IMPLICIT_DEFINITIONS = catalog.RARE_IMPLICIT_DEFINITIONS;
export const RARE_IMPLICIT_MAP = catalog.RARE_IMPLICIT_MAP;
