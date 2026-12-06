import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslatePipe, TranslateService, formatLocale } from '@shared/lib/i18n';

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
  readonly series: readonly WikiSeries[];
}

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
          <text x="40" [attr.y]="y(tick) + 4" text-anchor="end" class="wk-axis">{{ plot().yPrefix }}{{ number(tick) }}{{ plot().ySuffix }}</text>
        }
        @for (tick of xTicks(); track tick) {
          <text [attr.x]="x(tick)" y="210" text-anchor="middle" class="wk-axis">{{ number(tick) }}</text>
        }
        <path d="M46 12 V190 H548" fill="none" class="wk-axisline" />
        @for (series of lines(); track series.label) {
          <polyline [attr.points]="series.points" fill="none" [attr.stroke]="series.color" stroke-width="2.5"
            stroke-linejoin="round" [attr.stroke-dasharray]="series.dashed ? '6 5' : null" />
        }
        <line [attr.x1]="x(marker())" [attr.x2]="x(marker())" y1="12" y2="190" class="wk-mark" />
        @for (series of plot().series; track series.label) {
          <circle [attr.cx]="x(marker())" [attr.cy]="y(series.value(marker()))" r="4.5" fill="#fff"
            [attr.stroke]="series.color" stroke-width="2.5" />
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
  readonly marker = input.required<number>();

  protected readonly xTicks = computed(() => Array.from({ length: 6 }, (_, index) => this.plot().xMax * index / 5));
  protected readonly yTicks = computed(() => Array.from({ length: 5 }, (_, index) => this.plot().yMax * index / 4));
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

  protected number(value: number): string {
    return value.toLocaleString(formatLocale(this.i18n.locale(), 'interface'), { maximumFractionDigits: 1 });
  }
}
