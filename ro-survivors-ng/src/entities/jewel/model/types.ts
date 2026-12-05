/**
 * 寶石實體型別定義。
 * 不匯入其他 entity slice（如 item / job），雙手倍率與裝備欄位由參數傳入。
 */

/** 5 種寶石顏色代碼（g=祖母綠, r=紅寶石, y=黃水晶, o=黃玉, b=海藍寶） */
export type JewelColor = 'g' | 'r' | 'y' | 'o' | 'b';

/** 寶石品質等級（0..4：普通、優良、稀有、史詩、傳說） */
export type JewelQuality = 0 | 1 | 2 | 3 | 4;

/** 寶石可支援的 6 大基礎職業（用於紅／黃技能寶石） */
export type JewelBaseJobId =
  | 'swordsman'
  | 'mage'
  | 'archer'
  | 'acolyte'
  | 'thief'
  | 'merchant';

/** 黃寶石技能功能詞條類型 */
export type JewelUtilityKind = 'haste' | 'area' | 'reach' | 'pierce';

/** 綠／橘／藍固定屬性鍵值 */
export type FixedJewelStatKey =
  | 'str'
  | 'agi'
  | 'vit'
  | 'int'
  | 'dex'
  | 'luk'
  | 'crit'
  | 'cd'
  | 'area'
  | 'critDmg'
  | 'hp'
  | 'regen'
  | 'dr';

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
