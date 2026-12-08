import data from '../data/cosmetic-catalog.data.json';
import type { z } from 'zod';
import type schema from './cosmetic-catalog.schema';

/** 建置時驗證的靜態資料型別。 */
type Catalog = z.infer<typeof schema>['catalog'];

const catalog = data.catalog as unknown as Catalog;

export const COSMETIC_DEFINITIONS = catalog.COSMETIC_DEFINITIONS;
