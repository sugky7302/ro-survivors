import type { z } from 'zod';
import data from './data/affix-tiers.data.json';
import type schema from './affix-tiers.schema';

/** 經建置資料驗證的詞綴階級表。 */
export const AFFIX_TIER_DATA = data as unknown as z.infer<typeof schema>;
