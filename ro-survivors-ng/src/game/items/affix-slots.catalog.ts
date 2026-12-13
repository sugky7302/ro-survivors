import data from './data/affix-slots.data.json';
import type { z } from 'zod';
import type schema from './affix-slots.schema';

/** 經建置資料驗證的部位詞綴表。 */
export const AFFIX_SLOT_DATA = data as z.infer<typeof schema>;
