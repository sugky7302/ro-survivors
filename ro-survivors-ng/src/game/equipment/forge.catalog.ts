import catalog from './data/forge-tables.data.json';
import qualities from './data/forge-qualities.data.json';
import type { ForgeQuality } from './forge.constants';
import type { ForgeQualityRule } from './forge.types';
import type { ForgeTables } from './forge-tables.schema';

/** 依存檔品質值查詢建置時已驗證的鍛造規則。 */
export const FORGE_QUALITIES = qualities.FORGE_QUALITIES as unknown as Readonly<Record<ForgeQuality, ForgeQualityRule>>;

/** 提供獨立於品質孔位的精煉、試行圓盾與詞綴區間資料。 */
export const {
  FORGE_MILESTONES, FORGE_MAX_REFINE, FORGE_PITY_POINTS, FORGE_STEPS, FORGE_PILOT,
  FORGE_FIXED_STATS, FORGE_RANDOM_STATS, FORGE_SHIELD_SKILLS, FORGE_SKILL_ELEMENTS, FORGE_AFFIX_BANDS,
} = catalog as unknown as ForgeTables;
