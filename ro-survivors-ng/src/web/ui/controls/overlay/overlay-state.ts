/**
 * 共用覆蓋層狀態管理服務（對話框堆疊、Toast 佇列、浮動 Tooltip、載入遮罩與 --ui 縮放）。
 * 來源：build/main-B5fPZH1M.js（qe / ga / toast / m0）、docs/ui-kit/PLAN.md。
 */
import { Injectable, computed, signal } from '@angular/core';
import type { DialogRequest, LoadingState, ToastItem, ToastRequest, TooltipRequest } from './overlay.types';

/** 保存目前對話框及完成時需通知的呼叫端。 */
export interface ActiveDialogEntry {
  readonly id: number;
  readonly request: DialogRequest;
  readonly previousFocus: HTMLElement | null;
  readonly resolve: (actionId: string | null) => void;
}

export const DEFAULT_TOAST_DURATION_MS = 2600;
export const MIN_UI_SCALE = 0.75;
export const MAX_UI_SCALE = 2;

/** 將介面縮放比例夾限後寫入根元素 CSS 變數 --ui；0（自動）移除行內值以套用螢幕尺寸斷點（原作 m0()）。 */
export function applyUiScale(scale: number, root: HTMLElement | null = getDocumentRoot()): number {
  if (!Number.isFinite(scale) || scale <= 0) {
    root?.style.removeProperty('--ui');
    return 0;
  }
  const safeScale = Math.max(MIN_UI_SCALE, Math.min(MAX_UI_SCALE, scale));
  root?.style.setProperty('--ui', String(safeScale));
  return safeScale;
}

/** 依輸入裝置狀態切換根元素 .touch 樣式類別。 */
export function applyTouchMode(
  isTouch: boolean,
  root: HTMLElement | null = getDocumentRoot(),
): void {
  root?.classList.toggle('touch', isTouch);
}

/** 計算 Tooltip 在視窗內的夾限座標，避免超出邊界。 */
export function clampTooltipPosition(
  x: number,
  y: number,
  viewportWidth: number,
  viewportHeight: number,
  boxWidth = 280,
  boxHeight = 120,
  padding = 12,
): { left: number; top: number } {
  const maxLeft = Math.max(padding, viewportWidth - boxWidth - padding);
  const maxTop = Math.max(padding, viewportHeight - boxHeight - padding);
  return {
    left: Math.max(padding, Math.min(maxLeft, x + 14)),
    top: Math.max(padding, Math.min(maxTop, y + 14)),
  };
}

/** 取得浮層計算位置使用的文件根節點。 */
function getDocumentRoot(): HTMLElement | null {
  return typeof document !== 'undefined' ? document.documentElement : null;
}

/** 統一管理對話框、載入提示與短暫通知。 */
@Injectable({ providedIn: 'root' })
export class OverlayService {
  private nextId = 1;
  private readonly toastTimers = new Map<number, ReturnType<typeof setTimeout>>();

  private readonly _dialogs = signal<readonly ActiveDialogEntry[]>([]);
  private readonly _toasts = signal<readonly ToastItem[]>([]);
  private readonly _tooltip = signal<TooltipRequest | null>(null);
  private readonly _loading = signal<LoadingState | null>(null);

  readonly dialogs = this._dialogs.asReadonly();
  readonly activeDialog = computed(() => {
    const list = this._dialogs();
    return list.length > 0 ? list[list.length - 1] : null;
  });
  readonly toasts = this._toasts.asReadonly();
  readonly tooltip = this._tooltip.asReadonly();
  readonly loading = this._loading.asReadonly();

  /** 開啟通用對話框並回傳使用者點選的動作 ID（取消或關閉時回傳 null）。 */
  openDialog(request: DialogRequest): Promise<string | null> {
    const previousFocus =
      typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    return new Promise<string | null>((resolve) => {
      const entry: ActiveDialogEntry = {
        id: this.nextId++,
        request,
        previousFocus,
        resolve,
      };
      this._dialogs.update((list) => [...list, entry]);
    });
  }

  /** 開啟標準確認視窗，按下主要按鈕回傳 true，取消回傳 false。 */
  async confirm(
    title: string,
    message: string,
    confirmLabel: string,
    cancelLabel = '取消',
    danger = false,
  ): Promise<boolean> {
    const picked = await this.openDialog({
      title,
      message,
      actions: [
        { id: 'cancel', label: cancelLabel },
        { id: 'confirm', label: confirmLabel, primary: !danger, danger },
      ],
    });
    return picked === 'confirm';
  }

  /** 關閉最上層對話框，回傳指定動作 ID 並將焦點還原至開啟前的控制項。 */
  closeTopDialog(actionId: string | null = null): void {
    const list = this._dialogs();
    if (list.length === 0) return;
    const top = list[list.length - 1];
    this._dialogs.set(list.slice(0, -1));
    top.resolve(actionId);
    if (top.previousFocus && top.previousFocus.isConnected) {
      top.previousFocus.focus();
    }
  }

  /** 顯示浮動 Toast 訊息，逾時後自動移除。 */
  showToast(request: ToastRequest): number {
    const id = this.nextId++;
    const item: ToastItem = {
      id,
      text: request.text,
      tone: request.tone ?? 'default',
    };
    this._toasts.update((list) => [...list, item]);

    const duration = request.durationMs ?? DEFAULT_TOAST_DURATION_MS;
    if (duration > 0) {
      const timer = setTimeout(() => {
        this.dismissToast(id);
      }, duration);
      this.toastTimers.set(id, timer);
    }
    return id;
  }

  /** 主動移除指定 Toast 並清除計時器。 */
  dismissToast(id: number): void {
    const timer = this.toastTimers.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      this.toastTimers.delete(id);
    }
    this._toasts.update((list) => list.filter((item) => item.id !== id));
  }

  /** 清除全部 Toast 與計時器。 */
  clearToasts(): void {
    for (const timer of this.toastTimers.values()) {
      clearTimeout(timer);
    }
    this.toastTimers.clear();
    this._toasts.set([]);
  }

  /** 顯示浮動 Tooltip。 */
  showTooltip(request: TooltipRequest): void {
    this._tooltip.set(request);
  }

  /** 隱藏浮動 Tooltip。 */
  hideTooltip(): void {
    this._tooltip.set(null);
  }

  /** 顯示全畫面載入遮罩。 */
  showLoading(state: LoadingState): void {
    this._loading.set(state);
  }

  /** 更新載入遮罩文字或進度。 */
  updateLoading(patch: Partial<LoadingState>): void {
    const current = this._loading();
    if (!current) return;
    this._loading.set({ ...current, ...patch });
  }

  /** 隱藏載入遮罩。 */
  hideLoading(): void {
    this._loading.set(null);
  }

  /** 離開畫面時清理全部暫態覆蓋層與計時器。 */
  clearAll(): void {
    while (this._dialogs().length > 0) {
      this.closeTopDialog(null);
    }
    this.clearToasts();
    this.hideTooltip();
    this.hideLoading();
  }
}
