/**
 * 寶石實體型別定義。
 * 職業使用公開識別碼。雙手倍率與裝備欄位由參數傳入。
 */

import { JobId } from '@entities/job/@x/jewel';

/** 5 種寶石顏色代碼（g=祖母綠, r=紅寶石, y=黃水晶, o=黃玉, b=海藍寶） */
export const JewelColor = {
  Emerald: 'g',
  Ruby: 'r',
  Citrine: 'y',
  Topaz: 'o',
  Aquamarine: 'b',
} as const;
/** 由 JewelColor 常數取得可用值。 */
export type JewelColor = (typeof JewelColor)[keyof typeof JewelColor];

/** 寶石品質等級（0..4：普通、優良、稀有、史詩、傳說） */
export const JewelQuality = {
  Common: 0,
  Uncommon: 1,
  Rare: 2,
  Epic: 3,
  Legendary: 4,
} as const;
/** 由 JewelQuality 常數取得可用值。 */
export type JewelQuality = (typeof JewelQuality)[keyof typeof JewelQuality];

/** 寶石可支援的 6 大基礎職業（用於紅／黃技能寶石） */
export const JewelBaseJobId = {
  Swordsman: JobId.Swordsman,
  Mage: JobId.Mage,
  Archer: JobId.Archer,
  Acolyte: JobId.Acolyte,
  Thief: JobId.Thief,
  Merchant: JobId.Merchant,
} as const;
/** 由 JewelBaseJobId 常數取得可用值。 */
export type JewelBaseJobId = (typeof JewelBaseJobId)[keyof typeof JewelBaseJobId];

/** 黃寶石技能功能詞條類型 */
export const JewelUtilityKind = {
  Haste: 'haste',
  Area: 'area',
  Reach: 'reach',
  Pierce: 'pierce',
} as const;
/** 由 JewelUtilityKind 常數取得可用值。 */
export type JewelUtilityKind = (typeof JewelUtilityKind)[keyof typeof JewelUtilityKind];

/** 綠／橘／藍固定屬性鍵值 */
export const FixedJewelStatKey = {
  Str: 'str',
  Agi: 'agi',
  Vit: 'vit',
  Int: 'int',
  Dex: 'dex',
  Luk: 'luk',
  Crit: 'crit',
  Cd: 'cd',
  Area: 'area',
  CritDmg: 'critDmg',
  Hp: 'hp',
  Regen: 'regen',
  Dr: 'dr',
} as const;
/** 由 FixedJewelStatKey 常數取得可用值。 */
export type FixedJewelStatKey = (typeof FixedJewelStatKey)[keyof typeof FixedJewelStatKey];

/** 寶石顏色中繼資料 */
export interface JewelColorMeta {
  readonly color: JewelColor;
  readonly name: string;
  readonly colorLabel: string;
  readonly icon: string;
  readonly css: string;
  readonly allowedSlots: readonly string[] | null;
  readonly description: string;
}

/** 紅／黃技能寶石資格設定 */
export interface JewelSkillSpec {
  readonly dmg: boolean;
  readonly utils: readonly JewelUtilityKind[];
  readonly legacy?: readonly JewelUtilityKind[];
}

/** 已解析的寶石鍵值結構（對應 bundle na() 回傳值） */
export interface ParsedJewel {
  readonly color: JewelColor;
  readonly what: string;
  readonly util?: JewelUtilityKind;
  readonly quality: JewelQuality;
}

/** 技能寶石所屬職業與技能鍵值 */
export interface JewelSkillOwner {
  readonly job: JewelBaseJobId;
  readonly skill: string;
}

/** 寶石庫存映射表（jewelKey -> 持有數量） */
export type JewelStockMap = Readonly<Record<string, number>>;

/** 寶石分解純函式回傳結果 */
export interface JewelBreakResult {
  readonly dustGained: number;
  readonly brokenCount: number;
  readonly stock: Record<string, number>;
}

/** 寶石打造純函式回傳結果 */
export interface JewelCraftResult {
  readonly ok: boolean;
  readonly reason?: 'insufficient_dust' | 'insufficient_kafra' | 'invalid_color' | 'no_candidates';
  readonly jewelKey: string | null;
  readonly parsed: ParsedJewel | null;
  readonly dustRemaining: number;
  readonly kafraRemaining: number;
  readonly stock: Record<string, number>;
}

/** 寶石鑲嵌／拆除純函式回傳結果 */
export interface JewelSocketMutationResult {
  readonly changed: boolean;
  readonly slots: readonly (string | null)[];
  readonly stock: Record<string, number>;
  readonly removedJewelKey: string | null;
}
