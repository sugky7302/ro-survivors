import data from '../data/expanded-cards.data.json';
import type { z } from 'zod';
import type schema from './expanded-cards.schema';

/** 建置時驗證的靜態資料型別。 */
type Catalog = z.infer<typeof schema>['catalog'];

const catalog = data.catalog as unknown as Catalog;

export const EXPANDED_CARD_CATALOG = catalog.EXPANDED_CARD_CATALOG;
export const EXPANDED_CARD_DROPS = catalog.EXPANDED_CARD_DROPS;
export const ORIGINAL_CARD_EXPANDED_STATUS_INFLICTS = catalog.ORIGINAL_CARD_EXPANDED_STATUS_INFLICTS;
