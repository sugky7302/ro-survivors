import data from '../data/run-items.data.json';
import type { z } from 'zod';
import type schema from './run-items.schema';
import legacySources from '../../../../public/locales/en-us/equipment.json';
import { restoreCatalogSource } from '@shared/lib/i18n';

/** 建置時驗證的靜態資料型別。 */
type Catalog = z.infer<typeof schema>['catalog'];

const catalog = restoreCatalogSource(data.catalog as unknown as Catalog, 'equipment', legacySources);

export const RUN_ITEMS = catalog.RUN_ITEMS;
