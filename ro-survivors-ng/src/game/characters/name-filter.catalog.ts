import catalog from './data/name-filter.data.json';
import type { NameFilterData } from './name-filter.schema';

export const { BLOCKED_NAME_PATTERNS, NAME_CHARACTER_SUBSTITUTIONS }: NameFilterData = catalog;
