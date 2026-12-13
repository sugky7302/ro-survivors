import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { RoGearSocketRowComponent, type DetailIconRow } from './gear-socket-row/gear-socket-row.component';

/** 詳情底部的圖示列與標籤。沒有列時只顯示標籤。 */
export interface DetailFooter {
  readonly rows: readonly DetailIconRow[];
  readonly badge?: string;
}

/** 以相同版型顯示詳情底部。傳入選取範圍時，前幾列可用按鈕切換。 */
@Component({
  selector: 'ro-detail-footer',
  imports: [RoGearSocketRowComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (details()?.rows?.length) {
      <ul class="detail-rows" role="list">
        @for (row of details()?.rows; track $index) {
          <li [attr.data-shape]="row.shape" [attr.data-filled]="row.filled">
            <ro-gear-socket-row [row]="row" [selectable]="$index < selectableCount()"
              [selected]="selectedIndex() === $index" (activated)="rowSelected.emit($index)" />
          </li>
        }
      </ul>
    }
    <ng-content />
    @if (details()?.badge; as badge) {
      <span class="detail-badge">{{ badge }}</span>
    }
  `,
  styles: `
    :host { display: grid; gap: 7px; min-inline-size: 0; }
    .detail-rows { list-style: none; display: grid; gap: 3px; margin: 0; padding: 0; }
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
