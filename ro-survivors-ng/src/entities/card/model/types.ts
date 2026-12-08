import type { CardCompoundSlot } from './card-identifiers';
/**
 * 卡片實體型別定義。
 * 不匯入其他 entity slice；插槽操作均以純陣列與庫存表為參數。
 */

/** 卡片庫篩選頁籤（對應 bundle x0） */
export type CardFilterSlot = 'all' | CardCompoundSlot;

/** 卡片篩選頁籤定義 */
export type { CardFilterOption } from './cards.schema';

/** 卡片單一線性數值加成 */
export type { CardStatEffect } from './cards.schema';

/** 卡片單條效果描述 */
export type { CardBonusDefinition } from './cards.schema';

/** 卡片靜態定義（對應 bundle Zt / bG 與 manifest.cards） */
export type { CardDefinition } from './cards.schema';

/** 卡片庫存映射表（cardId -> 持有數量） */
export type CardStockMap = Readonly<Record<number, number>>;

/** 卡片職業主軸類型（避免跨 entity 匯入 job） */
export const CardJobScaling = {
  Melee: 'melee',
  Ranged: 'ranged',
  Magic: 'magic',
} as const;
/** 由 CardJobScaling 常數取得可用值。 */
export type CardJobScaling = (typeof CardJobScaling)[keyof typeof CardJobScaling];

/** 卡片插拔純函式回傳結果 */
export interface CardSocketMutationResult {
  readonly changed: boolean;
  readonly slots: readonly (number | null)[];
  readonly stock: Record<number, number>;
  readonly removedCardId: number | null;
}

/** 一次拆除全部卡片結果 */
export interface CardStripResult {
  readonly removedCount: number;
  readonly slots: readonly (number | null)[];
  readonly stock: Record<number, number>;
}

/** 卡片轉移結果（從舊裝備移至新裝備） */
export interface CardTransferResult {
  readonly movedCount: number;
  readonly returnedToStockCount: number;
  readonly fromSlots: readonly (number | null)[];
  readonly toSlots: readonly (number | null)[];
  readonly stock: Record<number, number>;
}

export { CardCompoundSlot } from './card-identifiers';
