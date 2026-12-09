import catalog from '../data/runes.data.json';
import type { RuneCatalog } from './runes.schema';

export type { RuneEffects, RuneId, RuneWord } from './runes.schema';

/** 讀取建置時已驗證的符文與配方。 */
export const { RUNES, RUNE_WORDS } = catalog as unknown as RuneCatalog;
