import data from '../data/expanded-cards.data.json';
import type { z } from 'zod';
import type schema from './expanded-cards.schema';
import legacySources from '../../../../public/locales/en-us/card.json';
import { restoreCatalogSource } from '@shared/lib/i18n';

/** 建置時驗證的靜態資料型別。 */
type Catalog = z.infer<typeof schema>['catalog'];

const catalog = restoreCatalogSource(data.catalog as unknown as Catalog, 'card', legacySources);

export const EXPANDED_CARD_CATALOG = catalog.EXPANDED_CARD_CATALOG;
export const EXPANDED_CARD_DROPS = catalog.EXPANDED_CARD_DROPS;
export const ORIGINAL_CARD_EXPANDED_STATUS_INFLICTS = catalog.ORIGINAL_CARD_EXPANDED_STATUS_INFLICTS;
