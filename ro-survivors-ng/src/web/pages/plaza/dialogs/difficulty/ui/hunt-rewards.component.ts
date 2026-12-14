import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { huntBenefits, HUNT_CAPS, type HuntRewards } from '@game/stages';
import { TranslatePipe } from '@web/adapters/locale';

/** 顯示封頂後實際倍率。區域寶石與指定卡片只在來源表允許時套用。 */
@Component({
  selector: 'ro-hunt-rewards',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  template: `
    <div class="rewards" aria-live="polite">
      @for (key of categories(); track key) {
        <div>
          <span>{{ ('stage.hunt.' + key) | translate }}</span>
          <strong>×{{ rewards()[key].toFixed(2) }}</strong>
          @if (rewards()[key] >= caps[key]) { <small>{{ 'stage.hunt.cap' | translate }}</small> }
        </div>
      }
    </div>
    @if (rewards().saturated) { <p>{{ 'stage.hunt.saturated' | translate }}</p> }
  `,
  styles: `
    .rewards { display: grid; grid-template-columns: repeat(auto-fit, minmax(115px, 1fr)); gap: 5px; }
    .rewards div { padding: 6px; border: 1px solid var(--ro-line); border-radius: 7px;
      background: var(--ro-surface); font-size: var(--fs-xs); }
    span { display: block; color: var(--ro-muted); }
    strong { color: var(--ro-blue-3); font-size: var(--fs-sm); }
    small, p { margin: 3px; font-weight: bold; color: light-dark(#875000, #ffd992); }
    @media (max-width: 470px) { .rewards { grid-template-columns: repeat(2, 1fr); } }
  `,
})
export class HuntRewardsComponent {
  readonly rewards = input.required<HuntRewards>();
  readonly caps = HUNT_CAPS;
  readonly entryId = input('');
  readonly categories = computed(() => huntBenefits(this.entryId()));
}
