import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@shared/lib/i18n';

/** 單列已格式化的效果。升級時包含選取前的目前值與選取後的總值。 */
export interface StatDeltaRow {
  readonly label: string;
  readonly amount: string;
  readonly current?: string;
  /** 選取後的總值；與原值一起顯示於比較括號。 */
  readonly after?: string;
  /** 累計值受遞減時顯示的實際生效值。 */
  readonly annotation?: string;
}

/** 置中顯示選卡與說明視窗的效果。空間不足時將比較值放到下一行。 */
@Component({
  selector: 'ro-stat-delta-rows',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="delta-list" role="list">
      @for (row of rows(); track $index) {
        <span class="delta-row" role="listitem">
          <span class="delta-main">
            <span class="delta-label">{{ row.label }}</span>
            <strong class="delta-amount">{{ row.amount }}</strong>
          </span>
          @if (row.after !== undefined) {
            <span class="delta-comparison">
              @if (row.current !== undefined) {
                <span class="delta-after">{{ 'global.statDelta.change' | translate: { before: row.current, after: row.after } }}</span>
              } @else {
                <span class="delta-after">{{ 'global.statDelta.after' | translate: { value: row.after } }}</span>
              }
              @if (row.annotation !== undefined) {
                <span class="delta-annotation">{{ row.annotation }}</span>
              }
            </span>
          }
        </span>
      }
    </span>
  `,
  styles: `
    :host { display: block; min-inline-size: 0; inline-size: 100%; }
    .delta-list { display: grid; gap: var(--delta-row-gap, 4px); justify-items: center; text-align: center; }
    .delta-row {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: center;
      gap: 0 .5em;
      min-inline-size: 0;
      max-inline-size: 100%;
      line-height: 1.3;
      font-variant-numeric: tabular-nums;
    }
    .delta-main {
      display: flex;
      align-items: end;
      gap: .3em;
      min-inline-size: 0;
      max-inline-size: 100%;
    }
    .delta-label { min-inline-size: 0; overflow-wrap: anywhere; }
    .delta-amount { font-weight: 800; white-space: nowrap; }
    .delta-comparison {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: center;
      gap: 0 .5em;
      min-inline-size: 0;
      max-inline-size: 100%;
    }
    .delta-after, .delta-annotation {
      min-inline-size: 0;
      max-inline-size: 100%;
      overflow-wrap: anywhere;
      color: var(--ro-muted);
      font-size: .85em;
      font-weight: 500;
    }
  `,
})
export class StatDeltaRowsComponent {
  readonly rows = input.required<readonly StatDeltaRow[]>();
}
