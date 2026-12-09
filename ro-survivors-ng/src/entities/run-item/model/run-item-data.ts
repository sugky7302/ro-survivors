import data from '../data/run-items.data.json';
import type { z } from 'zod';
import type schema from './run-items.schema';

/** 建置時驗證的靜態資料型別。 */
type Catalog = z.infer<typeof schema>['catalog'];

const catalog = data.catalog as unknown as Catalog;

export const RUN_ITEMS = catalog.RUN_ITEMS;
