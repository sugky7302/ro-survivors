import data from '../data/expanded-run-items.data.json';
import type { z } from 'zod';
import type schema from './expanded-run-items.schema';
import type { ExpandedRunItemSpec } from './expanded-run-items.schema';

/** 建置時驗證的靜態資料型別。 */
type Catalog = z.infer<typeof schema>['catalog'];

const catalog = data.catalog as unknown as Catalog;

export const EXPANDED_RUN_ITEM_LIST = catalog.EXPANDED_RUN_ITEM_LIST;

/** 依內部識別碼查詢擴充局內道具。 */
export const EXPANDED_RUN_ITEM_SPECS: Readonly<Record<string, ExpandedRunItemSpec>> =
  Object.fromEntries(EXPANDED_RUN_ITEM_LIST.map((item) => [item.id, item]));
