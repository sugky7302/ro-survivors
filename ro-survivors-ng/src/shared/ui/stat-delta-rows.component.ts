import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@shared/lib/i18n';

/** 單列已格式化的效果。升級時包含選取前的目前值。 */
export interface StatDeltaRow {
  readonly label: string;
  readonly amount: string;
  readonly current?: string;
}

/** 選卡與說明視窗共用的效果列。長名稱可換行，數字維持同一右緣。 */
@Component({
  selector: 'ro-stat-delta-rows',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="delta-list" role="list">
      @for (row of rows(); track $index) {
        <span class="delta-row" role="listitem">
          <span class="delta-label">{{ row.label }}</span>
          <span class="delta-values">
            <strong class="delta-amount">{{ row.amount }}</strong>
            @if (row.current !== undefined) {
              <small class="delta-current">{{ 'global.statDelta.current' | translate: { value: row.current } }}</small>
            }
          </span>
        </span>
      }
    </span>
  `,
  styles: `
    :host { display: block; min-inline-size: 0; inline-size: 100%; }
    .delta-list { display: grid; gap: var(--delta-row-gap, 6px); }
    .delta-row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) max-content;
      column-gap: 8px;
      align-items: start;
      line-height: 1.25;
    }
    .delta-label { text-align: start; overflow-wrap: anywhere; }
    .delta-values { display: grid; gap: 2px; text-align: end; font-variant-numeric: tabular-nums; }
    .delta-amount { font-weight: 800; }
    .delta-current { color: var(--ro-muted); font-size: .85em; font-weight: 500; }
  `,
})
export class StatDeltaRowsComponent {
  readonly rows = input.required<readonly StatDeltaRow[]>();
}
