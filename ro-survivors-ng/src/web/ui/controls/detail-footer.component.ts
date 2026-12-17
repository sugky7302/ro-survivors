import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import type { DetailFooter } from './detail-footer.types';
import { RoGearSocketRowComponent } from './gear-socket-row/gear-socket-row.component';

export type { DetailFooter } from './detail-footer.types';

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
