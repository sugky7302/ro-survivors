import type { TranslationDomain } from '@web/adapters/locale';

/** 開啟百科需要的領域，包含各章節參照的實體詞彙。 */
export const WIKI_TRANSLATION_DOMAINS = [
  'wiki', 'stage', 'achievement', 'festival', 'equipment', 'card', 'attribute', 'monster', 'job', 'skill', 'battle', 'talent', 'npc',
] as const satisfies readonly TranslationDomain[];
