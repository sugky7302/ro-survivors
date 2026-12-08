import data from '../data/achievement-catalog.data.json';
import type { z } from 'zod';
import type schema from './achievement-catalog.schema';

/** 建置時驗證的靜態資料型別。 */
type Catalog = z.infer<typeof schema>['catalog'];

const catalog = data.catalog as unknown as Catalog;

export const ACHIEVEMENT_CATEGORIES = catalog.ACHIEVEMENT_CATEGORIES;
export const ACHIEVEMENT_DEFINITIONS = catalog.ACHIEVEMENT_DEFINITIONS;
export const ACHIEVEMENT_PERKS = catalog.ACHIEVEMENT_PERKS;
