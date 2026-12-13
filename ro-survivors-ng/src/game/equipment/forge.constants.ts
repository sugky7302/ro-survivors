/** 新制品質沿用色票與存檔的數值位置。 */
export const ForgeQuality = {
  Poor: -1, Common: 0, Uncommon: 1, Rare: 2, Epic: 3, Legendary: 4, Artifact: 5,
} as const;

/** 由品質常數推導的存檔值。 */
export type ForgeQuality = (typeof ForgeQuality)[keyof typeof ForgeQuality];

/** 各品質容許的詞條類型。目前只實作基礎和指定技能。 */
export const ForgeAffixKind = {
  Base: 'base', Skill: 'skill', Element: 'element', Shape: 'shape', Summon: 'summon', Healing: 'healing',
} as const;

/** 由詞條類型常數取得的資格值。 */
export type ForgeAffixKind = (typeof ForgeAffixKind)[keyof typeof ForgeAffixKind];
