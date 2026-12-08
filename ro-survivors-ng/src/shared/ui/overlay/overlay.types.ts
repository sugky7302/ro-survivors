/**
 * 通用覆蓋層、對話框、Toast、Tooltip 與載入遮罩資料模型。
 * 來源：docs/ui-kit/PLAN.md、build/main-B5fPZH1M.js（qe / ga / toast / t4）。
 */
import type { TemplateRef } from '@angular/core';

export interface DialogAction {
  readonly id: string;
  readonly label: string;
  readonly primary?: boolean;
  readonly danger?: boolean;
  readonly disabled?: boolean;
}

export interface DialogRequest {
  readonly title: string;
  readonly message?: string;
  readonly template?: TemplateRef<unknown>;
  readonly templateContext?: Record<string, unknown>;
  readonly actions: readonly DialogAction[];
  /** 是否允許按 Escape 或點擊背景關閉（預設 true，並以 null 結束）。 */
  readonly dismissible?: boolean;
  readonly width?: string;
}

export type ToastTone = 'default' | 'success' | 'danger' | 'r0' | 'r1' | 'r2' | 'r3' | 'r4' | 'r5';

export interface ToastRequest {
  readonly text: string;
  readonly tone?: ToastTone;
  readonly durationMs?: number;
}

export interface ToastItem {
  readonly id: number;
  readonly text: string;
  readonly tone: ToastTone;
}

/** 顯示名稱與提示內容。提供品質階時以共用品質色呈現名稱。 */
export interface TooltipRequest {
  readonly text?: string;
  readonly title?: string;
  readonly quality?: number;
  readonly template?: TemplateRef<unknown>;
  readonly templateContext?: Record<string, unknown>;
  readonly x: number;
  readonly y: number;
}

export interface LoadingState {
  readonly label: string;
  readonly progress?: number;
}
