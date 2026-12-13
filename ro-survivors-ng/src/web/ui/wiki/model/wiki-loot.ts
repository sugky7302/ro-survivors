import catalog from '../data/wiki-loot.data.json';
import type { WikiLootData } from '../wiki-loot.schema';

/** 依原作順序提供局內事件、裝備欄位與品質詞綴。 */
export const { runRhythm, gearSlots, gearAffixes }: WikiLootData = catalog;
