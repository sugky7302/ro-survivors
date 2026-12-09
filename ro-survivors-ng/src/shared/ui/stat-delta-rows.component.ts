import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@shared/lib/i18n';

/** 單列已格式化的效果。升級時包含選取前的目前值與選取後的總值。 */
export interface StatDeltaRow {
  readonly label: string;
  readonly amount: string;
  readonly current?: string;
  /** 選取後的總值；與原值一起顯示於比較括號。 */
  readonly after?: string;
}

/** 選卡與說明視窗共用的效果列：每個效果一行「名稱 +N（原值 → 新值）」，置中；多個效果逐行排列。 */
@Component({
  selector: 'ro-stat-delta-rows',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="delta-list" role="list">
      @for (row of rows(); track $index) {
        <span class="delta-row" role="listitem">
          <span class="delta-label">{{ row.label }}</span>
          <strong class="delta-amount">{{ row.amount }}</strong>
          @if (row.current !== undefined && row.after !== undefined) {
            <span class="delta-after">{{ 'global.statDelta.change' | translate: { before: row.current, after: row.after } }}</span>
          } @else if (row.after !== undefined) {
            <span class="delta-after">{{ 'global.statDelta.after' | translate: { value: row.after } }}</span>
          }
        </span>
      }
    </span>
  `,
  styles: `
    :host { display: block; min-inline-size: 0; inline-size: 100%; }
    .delta-list { display: grid; gap: var(--delta-row-gap, 4px); justify-items: center; text-align: center; }
    .delta-row { line-height: 1.3; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
    .delta-label { margin-inline-end: .3em; }
    .delta-amount { font-weight: 800; }
    .delta-after { margin-inline-start: .2em; color: var(--ro-muted); font-size: .85em; font-weight: 500; white-space: nowrap; }
  `,
})
export class StatDeltaRowsComponent {
  readonly rows = input.required<readonly StatDeltaRow[]>();
}
