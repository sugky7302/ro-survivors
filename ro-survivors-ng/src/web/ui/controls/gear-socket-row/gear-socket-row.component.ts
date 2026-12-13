import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/** 一個卡片孔或鑲嵌孔。只有已知效果的已鑲嵌孔提供右側加成文字。 */
export interface DetailIconRow {
  readonly label: string;
  readonly icon?: string | null;
  readonly shape: 'card' | 'gem';
  readonly filled: boolean;
  readonly quality?: number;
  readonly bonus?: string;
}

/** 呈現單個裝備孔位。可選時由原生按鈕提供焦點、選取與啟用操作。 */
@Component({
  selector: 'ro-gear-socket-row',
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.data-quality]': 'row().quality ?? null',
  },
  templateUrl: './gear-socket-row.component.html',
  styleUrl: './gear-socket-row.component.css',
})
export class RoGearSocketRowComponent {
  readonly row = input.required<DetailIconRow>();
  readonly selectable = input(false);
  readonly selected = input(false);
  readonly activated = output<void>();
}
