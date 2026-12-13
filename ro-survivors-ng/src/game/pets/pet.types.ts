import type { PetTraining } from './pet-training.types';

/** 帳號已收藏的寵物狀態。舊紀錄可省略取得時間與配件旗標。 */
export interface PetEntry { readonly intimacy: number; readonly at?: number; readonly acc?: boolean }
/** 帳號共用的寵物收藏與訓練紀錄。 */
export interface PetCollection {
  readonly pets: Readonly<Record<string, PetEntry>>;
  readonly training?: PetTraining;
}

/** 結算攜帶時間和取得的蛋。跳過結算時不變更收藏。 */
export interface PetRunResult {
  readonly carried?: string;
  readonly seconds: number;
  readonly eggs: readonly number[];
  readonly now: number;
  readonly skipped?: boolean;
}

/** 購買成功時同時回傳新收藏與餘額。失敗時只提供拒絕原因。 */
export type PetPurchaseResult =
  | { readonly ok: true; readonly collection: PetCollection; readonly kafra: number }
  | { readonly ok: false; readonly reason: 'no-accessory' | 'not-owned' | 'already-purchased' | 'not-cordial' | 'insufficient-kafra' };

/** 進化成功後保留原寵物，失敗時回傳未滿足的條件。 */
export type PetEvolutionResult =
  | { readonly ok: true; readonly collection: PetCollection }
  | { readonly ok: false; readonly reason: 'not-evolution' | 'already-owned' | 'missing-parent' | 'not-loyal' | 'not-enough-kills' };
