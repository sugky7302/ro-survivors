import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslatePipe } from '@web/adapters/locale';

export interface WikiSlider {
  readonly id: string;
  readonly labelKey: string;
  readonly min: number;
  readonly max: number;
  readonly step?: number;
}

/** 供百科試算工具在指定範圍內調整數值。 */
@Component({
  selector: 'ro-wiki-slider',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  styleUrl: './wiki-slider.component.css',
  template: `
    <label class="wk-slider" [attr.for]="slider().id">
      <span>{{ slider().labelKey | translate }}</span>
      <input #range type="range" [id]="slider().id" [min]="slider().min" [max]="slider().max"
        [step]="slider().step ?? 1" [value]="value()" (input)="changed.emit(range.valueAsNumber)" />
      <output [attr.for]="slider().id">{{ value() }}</output>
    </label>
  `,
})
export class WikiSliderComponent {
  readonly slider = input.required<WikiSlider>();
  readonly value = input.required<number>();
  readonly changed = output<number>();
}
