import data from '../data/cards.data.json';
import type { z } from 'zod';
import type schema from './cards.schema';

/** 建置時驗證的靜態資料型別。 */
type Catalog = z.infer<typeof schema>['catalog'];

const catalog = data.catalog as unknown as Catalog;

export const CARD_ART_ALIASES = catalog.CARD_ART_ALIASES;
export const CARD_FILTER_SLOTS = catalog.CARD_FILTER_SLOTS;
export const CARD_CATALOG = catalog.CARD_CATALOG;
