/**
 * 全域覆蓋層宿主元件：集中呈現通用對話框、Toast 佇列、浮動 Tooltip 與載入遮罩。
 * 來源：docs/ui-kit/PLAN.md、build/main-B5fPZH1M.js（qe 開啟時聚焦最後按鈕 lastElementChild.focus()）。
 */
import { NgTemplateOutlet } from '@angular/common';
import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  viewChild,
  viewChildren,
} from '@angular/core';
import { RoButtonDirective } from '../ro-button';
import { DetailFooterComponent } from '../detail-footer.component';
import { RoWindowComponent } from '../ro-window';
import { StatDeltaRowsComponent } from '../stat-delta-rows.component';
import { OverlayService } from './overlay-state';
import { layoutRoPointTooltip, layoutRoTooltip } from './tooltip-placement';

/** 在根層呈現共用疊層，並統一處理提示框的定位與內容。 */
@Component({
  selector: 'ro-overlay-host',
  imports: [NgTemplateOutlet, RoWindowComponent, RoButtonDirective, StatDeltaRowsComponent, DetailFooterComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (overlay.activeDialog(); as active) {
      <dialog
        #dialogPanel
        class="overlay dialog-overlay"
        [attr.aria-label]="active.request.title"
        (cancel)="onCancel($event)"
        data-click-audio-exception="backdrop" (click)="onBackdropClick($event)"
      >
        <ro-window
          [windowTitle]="active.request.title"
          [width]="active.request.width ?? 'min(420px, calc((100vw - 24px) / var(--ui)))'"
        >
          @if (active.request.message) {
            <p class="dialog-message">{{ active.request.message }}</p>
          }
          @if (active.request.template) {
            <ng-container
              [ngTemplateOutlet]="active.request.template"
              [ngTemplateOutletContext]="active.request.templateContext ?? null"
            />
          }
          <div roWindowFooter class="btn-row end pad">
            @for (action of active.request.actions; track action.id) {
              <button
                #dialogActionButton
                type="button"
                roButton
                [variant]="action.danger ? 'danger' : action.primary ? 'primary' : 'default'"
                [disabled]="!!action.disabled"
                (click)="completeDialog(action.id)"
              >
                {{ action.label }}
              </button>
            }
          </div>
        </ro-window>
      </dialog>
    }

    @if (overlay.toasts().length > 0) {
      <div class="toast-stack" aria-live="polite">
        @for (toast of overlay.toasts(); track toast.id) {
          <div class="toast" [class]="'toast tone-' + toast.tone">{{ toast.text }}</div>
        }
      </div>
    }

    @if (overlay.tooltip(); as tip) {
      <div
        #tooltipPanel
        class="tooltip"
        [class.quality-tooltip]="tip.quality != null"
        [class.anchored-tooltip]="tip.anchor"
        [class.detail-tooltip]="tip.body"
        [attr.popover]="tip.anchor ? 'manual' : null"
        [attr.id]="tip.id"
        role="tooltip"
      >
        @if (tip.title) {
          <div class="tooltip-heading">
            @if (tip.body?.icon; as icon) { <img [src]="icon" alt="" /> }
            <div>
              <div class="tooltip-title" [class.quality-name]="tip.quality != null" [attr.data-quality]="tip.quality">{{ tip.title }}</div>
              @if (tip.body?.subtitle; as subtitle) { <small>{{ subtitle }}</small> }
            </div>
          </div>
        }
        @if (tip.body?.lines?.length) {
          <ul class="tooltip-lines" [class.plain]="tip.body?.plainLines">
            @for (line of tip.body?.lines; track $index) { <li>{{ line }}</li> }
          </ul>
        }
        @if (tip.body?.effectRows; as rows) {
          @if (rows.length) {
            <ro-stat-delta-rows class="tooltip-effects" [rows]="rows" />
          }
        }
        @if (tip.body?.rows?.length) {
          <dl class="tooltip-rows">
            @for (row of tip.body?.rows; track $index) {
              <dt>{{ row.label }}</dt><dd>{{ row.value }}</dd>
            }
          </dl>
        }
        @if (tip.text) {
          <div>{{ tip.text }}</div>
        }
        @if (tip.template) {
          <ng-container
            [ngTemplateOutlet]="tip.template"
            [ngTemplateOutletContext]="tip.templateContext ?? null"
          />
        }
        @if (tip.body?.detailFooter; as footer) {
          <ro-detail-footer class="tooltip-footer" [details]="footer" />
        }
      </div>
    }

    @if (overlay.loading(); as loadingState) {
      <div class="overlay loading-overlay" role="status" aria-live="polite">
        <div class="loading-ring" aria-hidden="true"></div>
        <div class="loading-text">{{ loadingState.label }}</div>
        @if (loadingState.progress !== undefined) {
          <div class="loading-progress" aria-hidden="true">
            <div
              class="loading-progress-fill"
              [style.width.%]="clampPercent(loadingState.progress)"
            ></div>
          </div>
        }
      </div>
    }
  `,
  styles: `
    .dialog-overlay {
      color: inherit;
      margin: 0;
      border: 0;
      box-sizing: border-box;
      inline-size: 100%;
      block-size: 100%;
      max-inline-size: none;
      max-block-size: none;
      overscroll-behavior: contain;
    }

    .dialog-overlay:not([open]) { display: none; }
    .dialog-overlay::backdrop { background: transparent; overflow: hidden; overscroll-behavior: contain; }

    .dialog-message {
      margin: 0;
      line-height: 1.55;
      white-space: pre-line;
    }

    .tooltip-title {
      font-weight: 900;
      color: var(--ro-blue-3);
      margin-bottom: 3px;
    }

    .tooltip-title.quality-name { color: var(--quality-light-ink); }
    .tooltip {
      overflow: hidden;
      overflow-wrap: anywhere;
    }
    .anchored-tooltip {
      inset: auto;
      margin: 0;
      box-sizing: border-box;
      inline-size: max-content;
    }
    .detail-tooltip .tooltip-heading { display: flex; align-items: center; gap: 8px; }
    .tooltip-heading img { inline-size: 26px; block-size: 26px; object-fit: contain; image-rendering: pixelated; }
    .tooltip-heading small { color: var(--ro-muted); }
    .tooltip-lines { padding-inline-start: 18px; margin: 8px 0 0; }
    /* 裝備提示的行首自帶 ◆／◇，不再加項目符號。 */
    .tooltip-lines.plain { padding-inline-start: 0; list-style: none; }
    .tooltip-effects { margin-block-start: 8px; }
    .tooltip-rows { display: grid; grid-template-columns: 1fr auto; gap: 2px 12px; margin: 7px 0 0; }
    .tooltip-rows dd { margin: 0; text-align: end; font-weight: 700; }
    .tooltip-footer { margin-block-start: 8px; }

    .loading-progress {
      width: min(240px, 70vw);
      height: 8px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.22);
      border: 1px solid rgba(255, 255, 255, 0.4);
      overflow: hidden;
    }

    .loading-progress-fill {
      height: 100%;
      background: linear-gradient(90deg, #8fd0ff, #fff);
      transition: width 0.12s ease-out;
    }
  `,
})
/** 將共用覆蓋層堆疊的頂層確認框掛到瀏覽器的原生對話框堆疊。 */
export class OverlayHostComponent {
  readonly overlay = inject(OverlayService);
  private readonly dialogPanel = viewChild<ElementRef<HTMLDialogElement>>('dialogPanel');
  private readonly tooltipPanel = viewChild<ElementRef<HTMLElement>>('tooltipPanel');

  private readonly actionButtons = viewChildren<ElementRef<HTMLButtonElement>>(
    'dialogActionButton',
  );

  /** 定位浮動提示，並在對話框開啟時聚焦最後一個可用動作。 */
  constructor() {
    afterRenderEffect((onCleanup) => {
      const tip = this.overlay.tooltip();
      const panel = this.tooltipPanel()?.nativeElement;
      if (!panel || !tip) return;
      const view = panel.ownerDocument.defaultView;
      if (!view) return;
      /** 以已渲染的尺寸與目前可視視窗定位提示。 */
      const place = () => {
        if (tip.anchor) layoutRoTooltip(tip.anchor, panel, 'above', tip.body?.maxViewportWidth);
        else layoutRoPointTooltip(tip, panel, tip.body?.maxViewportWidth);
      };
      place();

      const controller = new AbortController();
      const { signal } = controller;
      let frame: number | undefined;
      /** 每個影格最多處理一次捲動、視窗或內容尺寸變更。 */
      const schedulePosition = () => {
        if (frame !== undefined) return;
        frame = view.requestAnimationFrame(() => {
          frame = undefined;
          place();
        });
      };
      view.addEventListener('scroll', schedulePosition, { capture: true, passive: true, signal });
      view.addEventListener('resize', schedulePosition, { signal });
      view.visualViewport?.addEventListener('scroll', schedulePosition, { signal });
      view.visualViewport?.addEventListener('resize', schedulePosition, { signal });
      // 效果列與字型可能在首次定位後改變提示的寬高。
      const resizeObserver = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(schedulePosition);
      resizeObserver?.observe(panel);
      onCleanup(() => {
        controller.abort();
        resizeObserver?.disconnect();
        if (frame !== undefined) view.cancelAnimationFrame(frame);
      });
    });
    // 對話框開啟後自動聚焦最後一個可用動作按鈕（對應原作 lastElementChild.focus()）
    afterRenderEffect(() => {
      const active = this.overlay.activeDialog();
      const dialog = this.dialogPanel()?.nativeElement;
      if (!active || !dialog) return;
      if (!dialog.open) dialog.showModal?.();
      const buttons = this.actionButtons();
      for (let index = buttons.length - 1; index >= 0; index--) {
        const element = buttons[index]?.nativeElement;
        if (element && !element.disabled) {
          element.focus();
          break;
        }
      }
    });
  }

  /** 在允許取消的確認框上，點擊視窗外區域等同取消。 */
  onBackdropClick(event: MouseEvent): void {
    const active = this.overlay.activeDialog();
    if (!active || active.request.dismissible === false) return;
    if (event.target === event.currentTarget) {
      this.completeDialog(null);
    }
  }

  /** 接收瀏覽器傳給最上層原生對話框的關閉請求。 */
  onCancel(event: Event): void {
    event.preventDefault();
    if (this.overlay.activeDialog()?.request.dismissible !== false) this.completeDialog(null);
  }

  /** 結束最上層請求。若下方還有確認框，保留原生對話框以維持焦點範圍。 */
  completeDialog(actionId: string | null): void {
    const dialog = this.dialogPanel()?.nativeElement;
    if (dialog?.open && this.overlay.dialogs().length === 1) dialog.close();
    this.overlay.closeTopDialog(actionId);
  }

  clampPercent(ratio: number): number {
    if (!Number.isFinite(ratio)) return 0;
    return Math.round(Math.max(0, Math.min(1, ratio)) * 100);
  }
}
