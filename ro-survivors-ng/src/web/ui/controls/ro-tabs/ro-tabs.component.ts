/**
 * RO 風格頁籤列元件（支援鍵盤左右／Home／End 導覽、計數徽章與未讀紅點）。
 * 來源：ro-survivors-frontend-2026-12-02/build/main-hOcO6pzu.css（.tabs / .tab-btn / .has-new）。
 */
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  model,
  viewChildren,
} from '@angular/core';
import { TranslatePipe } from '@web/adapters/locale';

/** 描述可選分頁與顯示標籤。 */
export interface RoTabItem {
  readonly id: string;
  readonly label: string;
  readonly badge?: string | number;
  readonly hasNew?: boolean;
  readonly disabled?: boolean;
}

/** 顯示分頁並通知父元件切換選項。 */
@Component({
  selector: 'ro-tabs',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="tabs" [style.--tab-count]="tabs().length" [class.raised]="appearance() === 'raised'"
      [class.underline]="appearance() === 'underline'" role="tablist" [attr.aria-label]="ariaLabel() ?? ('global.tabs.navigation' | translate)">
      @for (tab of tabs(); track tab.id) {
        <button
          #tabButton
          type="button"
          role="tab"
          class="tab-btn"
          [class.active]="activeId() === tab.id"
          [class.has-new]="!!tab.hasNew"
          [disabled]="!!tab.disabled"
          [attr.aria-selected]="activeId() === tab.id"
          [attr.id]="idPrefix() ? idPrefix() + '-tab-' + tab.id : null"
          [attr.aria-controls]="idPrefix() ? idPrefix() + '-panel-' + tab.id : null"
          [attr.tabindex]="activeId() === tab.id ? 0 : -1"
          (click)="selectTab(tab)"
          (keydown)="onKeydown($event, tab.id)"
        >
          <span>{{ tab.label }}</span>
          @if (tab.badge !== undefined && tab.badge !== '') {
            <span class="tab-badge">{{ tab.badge }}</span>
          }
        </button>
      }
    </div>
  `,
  styles: `
    .tabs.raised {
      display: grid;
      grid-template-columns: repeat(var(--tab-columns, var(--tab-count)), minmax(0, 1fr));
      gap: 4px;
      padding: 3px;
      border: 1px solid light-dark(#d6e0f3, var(--ro-border));
      border-radius: 15px;
      background: light-dark(#eaf0fa, var(--ro-panel-2));
      box-shadow: inset 0 1px 2px rgb(30 55 104 / 6%);
    }

    .raised .tab-btn {
      min-height: var(--tab-min-height, 32px);
      min-width: 0;
      padding: 4px var(--tab-padding-inline, 10px);
      border: 1px solid transparent;
      border-radius: 11px;
      font-size: var(--tab-font-size, 14px);
      line-height: 1.25;
      white-space: var(--tab-white-space, normal);
      overflow-wrap: anywhere;
      transition: background-color 130ms, box-shadow 130ms, transform 130ms;
    }

    @media (max-width: 480px) {
      .raised .tab-btn { padding-inline: var(--tab-padding-inline, 4px); }
    }

    .raised .tab-btn:hover:not(:disabled, [aria-selected="true"]) {
      background-color: color-mix(in srgb, var(--ro-blue-2) 12%, transparent);
    }

    .raised .tab-btn[aria-selected="true"] {
      background: light-dark(#fff, var(--ro-surface));
      color: light-dark(#214699, var(--ro-blue-3));
      border-color: light-dark(#c4d3ed, var(--ro-border));
      box-shadow: 0 1px 2px rgb(30 56 116 / 18%), 0 3px 6px rgb(30 56 116 / 14%);
      transform: translateY(-1px);
    }

    .raised .tab-btn:focus-visible {
      outline: 2px solid var(--ro-blue-2);
      outline-offset: 1px;
    }

    .raised .tab-btn:active:not(:disabled) { transform: translateY(1px); }
    @media (prefers-reduced-motion: reduce) {
      .raised .tab-btn { transition: none; }
    }

    .tabs.underline {
      flex-wrap: nowrap;
      overflow-x: auto;
      gap: 8px;
      padding: 0;
      border: 0;
      border-block-end: 1px solid var(--ro-line);
      border-radius: 0;
      background: transparent;
      box-shadow: none;
    }

    .underline .tab-btn {
      flex: none;
      min-inline-size: 98px;
      padding: 10px 16px;
      border-radius: 8px 8px 0 0;
    }

    .underline .tab-btn[aria-selected="true"] {
      color: var(--ro-blue-3);
      background: light-dark(#eaf0fb, var(--ro-panel-2));
      box-shadow: none;
    }

    .underline .tab-btn[aria-selected="true"]::after {
      content: '';
      position: absolute;
      inset: auto 0 0;
      border-block-end: 3px solid currentColor;
    }

    .underline .tab-btn:focus-visible { outline-offset: -3px; }

    @media (max-width: 720px) {
      .underline .tab-btn {
        min-inline-size: 0;
        padding-inline: 10px;
      }
    }

    .tab-badge {
      font-size: var(--fs-xs);
      font-weight: 900;
      padding: 1px 6px;
      border-radius: 999px;
      background: rgba(36, 65, 142, 0.14);
      line-height: 1.2;
    }

    .tab-btn.active .tab-badge {
      background: light-dark(rgba(255, 255, 255, 0.26), color-mix(in srgb, var(--ro-surface) 26%, transparent));
    }
  `,
})
/** 為使用同一內容區域的頁籤提供選取與鍵盤導覽。 */
export class RoTabsComponent {
  readonly tabs = input.required<readonly RoTabItem[]>();
  readonly activeId = model<string>('');
  readonly ariaLabel = input<string>();
  readonly appearance = input<'default' | 'underline' | 'raised'>('default');
  readonly idPrefix = input<string>();

  private readonly tabButtons = viewChildren<ElementRef<HTMLButtonElement>>('tabButton');

  /** 將可用的分頁選擇交給呼叫端。 */
  selectTab(tab: RoTabItem): void {
    if (tab.disabled) return;
    this.activeId.set(tab.id);
  }

  /** 以方向鍵聚焦可用頁籤，並經由同一個啟動事件切換分頁。 */
  onKeydown(event: KeyboardEvent, currentId: string): void {
    const enabledTabs = this.tabs().filter((item) => !item.disabled);
    if (enabledTabs.length === 0) return;

    const currentIndex = enabledTabs.findIndex((item) => item.id === currentId);
    let nextTab: RoTabItem | undefined;

    switch (event.key) {
      case 'ArrowRight':
        nextTab = enabledTabs[(currentIndex + 1) % enabledTabs.length];
        break;
      case 'ArrowLeft':
        nextTab = enabledTabs[(currentIndex - 1 + enabledTabs.length) % enabledTabs.length];
        break;
      case 'Home':
        nextTab = enabledTabs[0];
        break;
      case 'End':
        nextTab = enabledTabs[enabledTabs.length - 1];
        break;
      default:
        return;
    }

    if (!nextTab) return;
    event.preventDefault();
    const rawIndex = this.tabs().findIndex((item) => item.id === nextTab.id);
    const button = this.tabButtons()[rawIndex]?.nativeElement;
    button?.focus();
    button?.click();
  }
}
