/**
 * 通用覆蓋層、對話框、Toast、Tooltip 與載入遮罩資料模型。
 * 來源：docs/ui-kit/PLAN.md、build/main-B5fPZH1M.js（qe / ga / toast / t4）。
 */
import type { TemplateRef } from '@angular/core';
import type { DetailFooter } from '../detail-footer.types';
import type { StatDeltaRow } from '../stat-delta-rows.component';

/** 描述對話框可回傳的操作。 */
export interface DialogAction {
  readonly id: string;
  readonly label: string;
  readonly primary?: boolean;
  readonly danger?: boolean;
  readonly disabled?: boolean;
}

/** 一般對話框資料。warning 可在正文下說明未符合的操作條件。 */
export interface DialogRequest {
  readonly title: string;
  readonly message?: string;
  readonly warning?: string;
  readonly template?: TemplateRef<unknown>;
  readonly templateContext?: Record<string, unknown>;
  readonly actions: readonly DialogAction[];
  /** 是否允許按 Escape 或點擊背景關閉（預設 true，並以 null 結束）。 */
  readonly dismissible?: boolean;
  readonly width?: string;
}

export const ToastTone = {
  Default: 'default',
  Success: 'success',
  Danger: 'danger',
  R0: 'r0',
  R1: 'r1',
  R2: 'r2',
  R3: 'r3',
  R4: 'r4',
  R5: 'r5',
} as const;

/** 通知可使用一般狀態色或物品稀有度色階。 */
export type ToastTone = (typeof ToastTone)[keyof typeof ToastTone];

/** 描述尚未加入顯示佇列的通知。 */
export interface ToastRequest {
  readonly text: string;
  readonly tone?: ToastTone;
  readonly durationMs?: number;
}

/** 表示可識別並移除的畫面通知。 */
export interface ToastItem {
  readonly id: number;
  readonly text: string;
  readonly tone: ToastTone;
}

/** 詳細提示的名稱、品質和內容。文字已套用介面語系。 */
export interface QualityTooltipContent {
  readonly title: string;
  readonly quality?: number;
  readonly body?: TooltipDetails;
}

/** 詳細提示的標頭、條列效果與數值。 */
export interface TooltipDetails {
  readonly subtitle?: string;
  /** 持有或堆疊數量，顯示在名稱後面（×N）。 */
  readonly quantity?: number;
  readonly icon?: string;
  /** 提示圖與道具欄使用同一個局內道具 ID。 */
  readonly runItemId?: string;
  /** 裝備圖示由共用元件依編號和品質呈現。 */
  readonly gearItemId?: number;
  /** 限制提示在可視視窗中的寬度，單位為已套用介面縮放的 CSS 像素。 */
  readonly maxViewportWidth?: number;
  readonly lines?: readonly string[];
  /** 條列不顯示項目符號（裝備提示的行首自帶 ◆／◇）。 */
  readonly plainLines?: boolean;
  readonly effectRows?: readonly StatDeltaRow[];
  /** 顯示於數值下方的適用條件。 */
  readonly note?: string;
  /** 含名稱及完整說明的條列。emphasized 強調會改變操作方式的效果。 */
  readonly descriptions?: readonly {
    readonly label: string;
    readonly description: string;
    readonly emphasized?: boolean;
  }[];
  readonly rows?: readonly { readonly label: string; readonly value: string }[];
  readonly detailFooter?: DetailFooter;
  /** 目前職業無法使用時的紅字說明，顯示在提示最下方。 */
  readonly restriction?: string;
}

/** 顯示名稱與提示內容。提供品質階時以共用品質色呈現名稱。 */
interface TooltipContent {
  readonly text?: string;
  readonly title?: string;
  readonly quality?: number;
  readonly template?: TemplateRef<unknown>;
  readonly templateContext?: Record<string, unknown>;
  readonly body?: TooltipDetails;
  readonly id?: string;
}

/** 錨點提示使用元素位置，座標提示使用視窗座標。 */
export type TooltipRequest = TooltipContent & (
  | { readonly anchor: HTMLElement }
  | { readonly anchor?: undefined; readonly x: number; readonly y: number }
);

/** 描述載入期間呈現的訊息及進度。 */
export interface LoadingState {
  readonly label: string;
  readonly progress?: number;
}
