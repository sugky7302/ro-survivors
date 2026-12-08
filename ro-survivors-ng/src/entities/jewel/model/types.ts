import type { JewelColor, JewelQuality, JewelBaseJobId, JewelUtilityKind } from './jewel-identifiers';
/**
 * 寶石實體型別定義。
 * 職業使用公開識別碼。雙手倍率與裝備欄位由參數傳入。
 */

/** 寶石顏色中繼資料 */
export type { JewelColorMeta } from './jewels.schema';

/** 紅／黃技能寶石資格設定 */
export type { JewelSkillSpec } from './jewels.schema';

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

export { JewelColor, JewelQuality, JewelBaseJobId, JewelUtilityKind, FixedJewelStatKey } from './jewel-identifiers';
