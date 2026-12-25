/**
 * RO 風格通用視窗元件（支援標題列、右上角關閉鈕、內容投影與頁尾按鈕區投影）。
 * 來源：ro-survivors-frontend-2026-12-02/build/main-hOcO6pzu.css（.ro-window / .ro-title / .ro-body）。
 */
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslatePipe } from '@web/adapters/locale';

/** 提供共用視窗框架及內容投影位置。 */
@Component({
  selector: 'ro-window',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'ro-window',
    '[style.width]': 'width()',
  },
  template: `
    @if (windowTitle()) {
      <div class="ro-title">
        <ng-content select="[roWindowTitleStart]" />
        <span class="ro-title-text">{{ windowTitle() }}<ng-content select="[roWindowTitleSuffix]" /></span>
        <ng-content select="[roWindowHeaderExtra]" />
        @if (closable()) {
          <button
            type="button"
            class="ro-window-close"
            [attr.aria-label]="closeLabel() ?? ('global.window.defaultCloseLabel' | translate)"
            (click)="closed.emit()"
          >
            ×
          </button>
        }
      </div>
    }
    <div class="ro-body" [class.no-pad]="!padded()">
      <ng-content />
    </div>
    <ng-content select="[roWindowFooter]" />
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
    }

    .ro-title:has(> [roWindowTitleStart])::before {
      display: none;
    }

    .ro-window-close {
      flex: none;
      width: 26px;
      height: 26px;
      border: 0;
      border-radius: 7px;
      background: light-dark(rgba(255, 255, 255, 0.18), color-mix(in srgb, var(--ro-surface) 18%, transparent));
      color: #fff;
      font-size: 18px;
      font-weight: 800;
      line-height: 1;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }

    .ro-window-close:hover {
      background: light-dark(rgba(255, 255, 255, 0.34), color-mix(in srgb, var(--ro-surface) 34%, transparent));
    }
  `,
})
/** 呈現共用視窗與可選的關閉操作。 */
export class RoWindowComponent {
  readonly windowTitle = input<string>('');
  readonly closable = input<boolean>(false);
  readonly closeLabel = input<string | null>(null);
  readonly padded = input<boolean>(true);
  readonly width = input<string | null>(null);

  readonly closed = output<void>();
}
