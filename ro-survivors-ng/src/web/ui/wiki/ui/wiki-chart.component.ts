import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslatePipe, TranslateService, formatLocale } from '@web/adapters/locale';

export interface WikiSeries {
  readonly label: string;
  readonly color: string;
  readonly value: (x: number) => number;
  readonly dashed?: boolean;
}

export interface WikiChart {
  readonly xMax: number;
  readonly yMax: number;
  readonly xLabel: string;
  readonly ySuffix?: string;
  readonly yPrefix?: string;
  /** 選用：Y 軸刻度段數（預設 4，對應 5 個刻度線）。 */
  readonly yTicks?: number;
  /** 選用：自訂 Y 軸刻度文字格式器（例如 Base EXP 對數刻度 `1` / `1k` / `1M`）。 */
  readonly yFormat?: (tick: number) => string;
  /** 選用：是否顯示互動標記線（預設 true）。 */
  readonly showMarker?: boolean;
  readonly series: readonly WikiSeries[];
}

/** 以圖表呈現百科章節的數值變化。 */
@Component({
  selector: 'ro-wiki-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  styleUrl: './wiki-chart.component.css',
  template: `
    <div class="wk-chart">
      <svg viewBox="0 0 560 220" role="img" [attr.aria-label]="plot().xLabel | translate">
        @for (tick of yTicks(); track tick) {
          <line x1="46" x2="548" [attr.y1]="y(tick)" [attr.y2]="y(tick)" class="wk-grid" />
          <text x="40" [attr.y]="y(tick) + 4" text-anchor="end" class="wk-axis">{{ formatY(tick) }}</text>
        }
        @for (tick of xTicks(); track tick) {
          <text [attr.x]="x(tick)" y="210" text-anchor="middle" class="wk-axis">{{ number(tick) }}</text>
        }
        <path d="M46 12 V190 H548" fill="none" class="wk-axisline" />
        @for (series of lines(); track series.label) {
          <polyline [attr.points]="series.points" fill="none" [attr.stroke]="series.color" stroke-width="2.5"
            stroke-linejoin="round" [attr.stroke-dasharray]="series.dashed ? '6 5' : null" />
        }
        @if (plot().showMarker !== false) {
          <line [attr.x1]="x(marker())" [attr.x2]="x(marker())" y1="12" y2="190" class="wk-mark" />
          @for (series of plot().series; track series.label) {
            <circle [attr.cx]="x(marker())" [attr.cy]="y(series.value(marker()))" r="4.5" fill="#fff"
              [attr.stroke]="series.color" stroke-width="2.5" />
          }
        }
      </svg>
      <div class="wk-legend">
        @for (series of plot().series; track series.label) {
          <span><i [style.background]="series.color"></i>{{ series.label | translate }}</span>
        }
        <em>{{ plot().xLabel | translate }}</em>
      </div>
    </div>
  `,
})
export class WikiChartComponent {
  private readonly i18n = inject(TranslateService);
  readonly plot = input.required<WikiChart>();
  readonly marker = input<number>(0);

  protected readonly xTicks = computed(() => Array.from({ length: 6 }, (_, index) => this.plot().xMax * index / 5));
  protected readonly yTicks = computed(() => {
    const steps = this.plot().yTicks ?? 4;
    return Array.from({ length: steps + 1 }, (_, index) => this.plot().yMax * index / steps);
  });
  protected readonly lines = computed(() => this.plot().series.map((series) => ({
    ...series,
    points: Array.from({ length: 121 }, (_, index) => {
      const value = this.plot().xMax * index / 120;
      return this.x(value).toFixed(1) + ',' + this.y(series.value(value)).toFixed(1);
    }).join(' '),
  })));

  protected x(value: number): number {
    return 46 + value / this.plot().xMax * 502;
  }

  protected y(value: number): number {
    return 190 - Math.max(0, Math.min(value, this.plot().yMax)) / this.plot().yMax * 178;
  }

  protected formatY(tick: number): string {
    const custom = this.plot().yFormat;
    if (custom) return custom(tick);
    return `${this.plot().yPrefix ?? ''}${this.number(tick)}${this.plot().ySuffix ?? ''}`;
  }

  protected number(value: number): string {
    return value.toLocaleString(formatLocale(this.i18n.locale(), 'interface'), { maximumFractionDigits: 1 });
  }
}
