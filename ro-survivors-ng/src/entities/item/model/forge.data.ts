import catalog from '../data/forge-tables.data.json';
import { ForgeSkillEffectKind } from './forge-skill-effect';
import type { ForgeTables } from './forge-tables.schema';

export type { ForgeStep } from './forge-tables.schema';

/** 新制品質沿用色票與存檔的數值位置。 */
export const ForgeQuality = {
  Poor: -1, Common: 0, Uncommon: 1, Rare: 2, Epic: 3, Legendary: 4, Artifact: 5, Heirloom: 6,
} as const;

/** 由品質常數推導的存檔值。 */
export type ForgeQuality = (typeof ForgeQuality)[keyof typeof ForgeQuality];

/** 各品質容許的詞條類型。目前只實作基礎和指定技能。 */
export const ForgeAffixKind = {
  Base: 'base', Skill: 'skill', Element: 'element', Shape: 'shape', Summon: 'summon', Healing: 'healing',
} as const;

/** 由詞條類型常數取得的資格值。 */
export type ForgeAffixKind = (typeof ForgeAffixKind)[keyof typeof ForgeAffixKind];

/** 依品質限制詞條數、層級及開孔。孔位上限只作資格資料。 */
export interface ForgeQualityRule {
  readonly key: string;
  readonly fixed: number;
  readonly random: number;
  readonly tiers: readonly [number, number];
  readonly cardSockets: readonly [number, number];
  readonly jewelSockets: number;
  readonly runeSockets: number;
  readonly kinds: readonly ForgeAffixKind[];
  readonly specialLimit: number;
  readonly baseMultiplier: number;
  readonly score: number;
}

const base = [ForgeAffixKind.Base] as const;
const skill = [...base, ForgeAffixKind.Skill] as const;
const element = [...skill, ForgeAffixKind.Element] as const;
const shape = [...element, ForgeAffixKind.Shape] as const;
const all = [...shape, ForgeAffixKind.Summon, ForgeAffixKind.Healing] as const;

/** 方案 C 第 2 節的八個品質。 */
export const FORGE_QUALITIES: Readonly<Record<ForgeQuality, ForgeQualityRule>> = {
  [ForgeQuality.Poor]: { key: 'poor', fixed: 1, random: 0, tiers: [1, 1], cardSockets: [0, 0], jewelSockets: 0, runeSockets: 0, kinds: base, specialLimit: 0, baseMultiplier: 0.92, score: 2 },
  [ForgeQuality.Common]: { key: 'common', fixed: 1, random: 1, tiers: [1, 1], cardSockets: [0, 0], jewelSockets: 0, runeSockets: 0, kinds: base, specialLimit: 0, baseMultiplier: 1, score: 3 },
  [ForgeQuality.Uncommon]: { key: 'uncommon', fixed: 1, random: 2, tiers: [1, 1], cardSockets: [1, 1], jewelSockets: 0, runeSockets: 0, kinds: base, specialLimit: 0, baseMultiplier: 1.04, score: 4 },
  [ForgeQuality.Rare]: { key: 'rare', fixed: 2, random: 2, tiers: [1, 2], cardSockets: [2, 1], jewelSockets: 1, runeSockets: 0, kinds: skill, specialLimit: 1, baseMultiplier: 1.08, score: 5 },
  [ForgeQuality.Epic]: { key: 'epic', fixed: 2, random: 3, tiers: [1, 2], cardSockets: [3, 1], jewelSockets: 1, runeSockets: 2, kinds: element, specialLimit: 1, baseMultiplier: 1.12, score: 6 },
  [ForgeQuality.Legendary]: { key: 'legendary', fixed: 2, random: 4, tiers: [2, 3], cardSockets: [4, 2], jewelSockets: 1, runeSockets: 3, kinds: shape, specialLimit: 2, baseMultiplier: 1.16, score: 7 },
  [ForgeQuality.Artifact]: { key: 'artifact', fixed: 3, random: 4, tiers: [2, 3], cardSockets: [4, 2], jewelSockets: 2, runeSockets: 4, kinds: all, specialLimit: 2, baseMultiplier: 1.20, score: 8 },
  [ForgeQuality.Heirloom]: { key: 'heirloom', fixed: 3, random: 5, tiers: [3, 4], cardSockets: [4, 2], jewelSockets: 2, runeSockets: 4, kinds: all, specialLimit: 2, baseMultiplier: 1.24, score: 9 },
};

/** 提供獨立於品質孔位的精煉、試行圓盾與詞綴區間資料。 */
export const {
  FORGE_MILESTONES, FORGE_MAX_REFINE, FORGE_PITY_POINTS, FORGE_STEPS, FORGE_PILOT,
  FORGE_FIXED_STATS, FORGE_RANDOM_STATS, FORGE_SHIELD_SKILLS, FORGE_SKILL_ELEMENTS, FORGE_AFFIX_BANDS,
} = catalog as unknown as ForgeTables;

/** 測試盾牌可抽到的條件詞條，依品質分流。 */
export const FORGE_SHIELD_EFFECTS = [
  ...FORGE_SHIELD_SKILLS.map((skill) => ({ stat: 'skill' as const, skill, kind: ForgeAffixKind.Skill })),
  ...FORGE_SKILL_ELEMENTS.map((skill) => ({ stat: ForgeSkillEffectKind.Element, skill, kind: ForgeAffixKind.Element })),
  { stat: ForgeSkillEffectKind.Summon, kind: ForgeAffixKind.Summon },
  { stat: ForgeSkillEffectKind.Healing, kind: ForgeAffixKind.Healing },
] as const;
