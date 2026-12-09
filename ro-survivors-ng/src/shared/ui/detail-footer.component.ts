import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/** 一列已翻譯的資訊。圖示載入前可用對應形狀表示狀態。 */
export interface DetailIconRow {
  readonly label: string;
  readonly icon?: string | null;
  readonly shape: 'card' | 'gem';
  readonly filled: boolean;
}

/** 詳情底部的圖示列與標籤。沒有列時只顯示標籤。 */
export interface DetailFooter {
  readonly rows: readonly DetailIconRow[];
  readonly badge?: string;
}

/** 以相同版型顯示詳情底部。傳入選取範圍時，前幾列可用按鈕切換。 */
@Component({
  selector: 'ro-detail-footer',
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (details()?.rows?.length) {
      <ul class="detail-rows" role="list">
        @for (row of details()?.rows; track $index) {
          <li [attr.data-shape]="row.shape" [attr.data-filled]="row.filled">
            @if ($index < selectableCount()) {
              <button type="button" [attr.aria-pressed]="selectedIndex() === $index" (click)="rowSelected.emit($index)">
                <ng-container [ngTemplateOutlet]="iconLabel" [ngTemplateOutletContext]="{ $implicit: row }" />
              </button>
            } @else {
              <ng-container [ngTemplateOutlet]="iconLabel" [ngTemplateOutletContext]="{ $implicit: row }" />
            }
          </li>
        }
      </ul>
    }
    <ng-content />
    @if (details()?.badge; as badge) {
      <span class="detail-badge">{{ badge }}</span>
    }
    <ng-template #iconLabel let-row>
      <span class="detail-icon-label">
        @if (row.icon) {
          <img [src]="row.icon" alt="" />
        } @else {
          <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false" [attr.fill]="row.filled ? 'currentColor' : 'none'">
            @if (row.shape === 'card') {
              <rect x="5" y="2.5" width="10" height="15" rx="1.5" />
            } @else {
              <path d="M3 7 6.5 3.5h7L17 7l-7 9.5L3 7Zm0 0h14M7 7l3 9.5L13 7" />
            }
          </svg>
        }
        <span>{{ row.label }}</span>
      </span>
    </ng-template>
  `,
  styles: `
    :host { display: grid; gap: 7px; min-inline-size: 0; }
    .detail-rows { list-style: none; display: grid; gap: 3px; margin: 0; padding: 0; }
    .detail-icon-label {
      display: flex;
      align-items: center;
      gap: 6px;
      min-block-size: 20px;
      font-size: var(--fs-xs);
      color: var(--ro-text);
      overflow-wrap: anywhere;
    }
    img, svg { flex: none; inline-size: 18px; block-size: 18px; }
    img { object-fit: contain; }
    li[data-shape="gem"] img { image-rendering: pixelated; }
    svg { color: var(--ro-blue-3); stroke: currentColor; stroke-width: 1.45; stroke-linejoin: round; }
    button {
      inline-size: 100%;
      display: block;
      border: 1px solid var(--ro-line);
      border-radius: 7px;
      background: var(--ro-panel-2);
      padding: 3px 6px;
      text-align: start;
      cursor: pointer;
    }
    button[aria-pressed="true"] { border-color: var(--ro-blue-2); }
    .detail-badge {
      justify-self: start;
      border: 1px solid var(--ro-line);
      border-radius: 999px;
      background: var(--ro-panel-2);
      padding: 1px 8px;
      color: var(--ro-text);
      font-size: var(--fs-xs);
      font-weight: 900;
      white-space: nowrap;
    }
  `,
})
export class DetailFooterComponent {
  readonly details = input.required<DetailFooter | undefined>();
  readonly selectableCount = input(0);
  readonly selectedIndex = input<number | null>(null);
  readonly rowSelected = output<number>();
}
