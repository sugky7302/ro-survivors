import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@shared/lib/i18n';
import type { DpsView } from '../model/dps-meter.view';

/** 即時 DPS 面板：列出每個技能的傷害與比例。 */
@Component({
  selector: 'dps-meter',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="dps" data-testid="dps-meter">
      <h3>{{ 'Daño de la partida' | translate }}</h3>
      @for (entry of view().entries; track entry.skillKey) {
        <div class="dps-row">
          <span>{{ entry.skillKey | translate }}</span>
          <i [style.width.%]="entry.ratio * 100"></i>
          <b>{{ entry.damage }}</b>
        </div>
      }
      <div class="dps-total">{{ 'Daño total' | translate }}: {{ view().totalDamage }}</div>
    </div>
  `,
  styles: [
    `
      .dps { display: flex; flex-direction: column; gap: 4px; }
      .dps-row { display: flex; align-items: center; gap: 6px; }
      .dps-row i { height: 6px; background: #4c8aff; border-radius: 3px; }
      .dps-total { font-weight: 700; }
    `,
  ],
})
export class DpsMeterComponent {
  readonly view = input.required<DpsView>();
}
