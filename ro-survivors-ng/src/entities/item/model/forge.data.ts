import { ForgeSkillEffectKind } from './forge-skill-effect';
import { PrimaryAffixStat, SecondaryAffixStat, type RefineOreId } from './types';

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

/** 提升品質的精煉等級，滿品質後仍可繼續強化基礎攻防。 */
export const FORGE_MILESTONES = [4, 7, 10, 12, 14, 15] as const;
export const FORGE_MAX_REFINE = 15;
export const FORGE_PITY_POINTS = 10;

/** 一次精煉所需資源和達成後的基礎攻防倍率。 */
export interface ForgeStep {
  readonly chance: number;
  readonly ores: readonly [RefineOreId, RefineOreId];
  readonly count: number;
  readonly zeny: number;
  readonly multiplier: number;
}

/** 方案 C 第 3 節的等級 1–15。 */
export const FORGE_STEPS: readonly ForgeStep[] = [
  { chance: 100, ores: [1010, 1010], count: 1, zeny: 25, multiplier: 1.04 },
  { chance: 100, ores: [1010, 1010], count: 1, zeny: 40, multiplier: 1.08 },
  { chance: 100, ores: [1010, 1010], count: 1, zeny: 55, multiplier: 1.12 },
  { chance: 100, ores: [1010, 1010], count: 2, zeny: 75, multiplier: 1.16 },
  { chance: 90, ores: [1011, 1011], count: 1, zeny: 110, multiplier: 1.22 },
  { chance: 80, ores: [1011, 1011], count: 1, zeny: 150, multiplier: 1.28 },
  { chance: 70, ores: [1011, 1011], count: 2, zeny: 220, multiplier: 1.34 },
  { chance: 65, ores: [984, 985], count: 1, zeny: 300, multiplier: 1.46 },
  { chance: 60, ores: [984, 985], count: 1, zeny: 420, multiplier: 1.58 },
  { chance: 55, ores: [984, 985], count: 2, zeny: 600, multiplier: 1.70 },
  { chance: 50, ores: [7620, 7619], count: 1, zeny: 1200, multiplier: 1.74 },
  { chance: 45, ores: [7620, 7619], count: 2, zeny: 1600, multiplier: 1.79 },
  { chance: 40, ores: [7620, 7619], count: 2, zeny: 2200, multiplier: 1.84 },
  { chance: 35, ores: [7620, 7619], count: 3, zeny: 3000, multiplier: 1.90 },
  { chance: 30, ores: [7620, 7619], count: 4, zeny: 4000, multiplier: 1.96 },
];

/** 資料開關只影響指定基底的新掉落；同 ID 的舊實例仍依舊規則。 */
export const FORGE_PILOT = { enabled: true, itemId: 2104 } as const;

/** 測試圓盾的固定詞條依品質依序開放。 */
export const FORGE_FIXED_STATS = [PrimaryAffixStat.Vit, SecondaryAffixStat.Armor, SecondaryAffixStat.Hp] as const;

/** 測試圓盾的基本候選。固定詞條另外保留。 */
export const FORGE_RANDOM_STATS = [
  PrimaryAffixStat.Str, PrimaryAffixStat.Agi, PrimaryAffixStat.Int, PrimaryAffixStat.Dex, PrimaryAffixStat.Luk,
] as const;

/** 首批指定技能只包含可用盾牌施放的傷害技能。 */
export const FORGE_SHIELD_SKILLS = ['shield_bash', 'shield_charge', 'holy_cross', 'grand_cross', 'shield_boomerang'] as const;

/** 裝備已登錄的元素目標。 */
export const FORGE_SKILL_ELEMENTS = ['fire', 'water', 'wind', 'earth', 'holy'] as const;

/** 測試盾牌可抽到的條件詞條，依品質分流。 */
export const FORGE_SHIELD_EFFECTS = [
  ...FORGE_SHIELD_SKILLS.map((skill) => ({ stat: 'skill' as const, skill, kind: ForgeAffixKind.Skill })),
  ...FORGE_SKILL_ELEMENTS.map((skill) => ({ stat: ForgeSkillEffectKind.Element, skill, kind: ForgeAffixKind.Element })),
  { stat: ForgeSkillEffectKind.Summon, kind: ForgeAffixKind.Summon },
  { stat: ForgeSkillEffectKind.Healing, kind: ForgeAffixKind.Healing },
] as const;

/** 方案 C 的屬性、護甲、HP 和指定技能數值區間。 */
export const FORGE_AFFIX_BANDS = {
  primary: [[1, 2], [3, 4], [5, 6], [7, 8]],
  hp: [[6, 10], [11, 18], [19, 28], [29, 40]],
  armorTenths: [[4, 8], [9, 14], [15, 20], [21, 28]],
  skillPercent: [[5, 7], [8, 10], [11, 13], [14, 16]],
  elementDamage: [[6, 7], [8, 10], [11, 13], [14, 16]],
  healing: [[3, 4], [5, 6], [7, 8], [9, 10]],
} as const;
