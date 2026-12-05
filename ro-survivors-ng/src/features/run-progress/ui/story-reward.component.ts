import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import type { Character } from '@entities/character';
import { TranslatePipe } from '@shared/lib/i18n';
import { RoButtonDirective, RoWindowComponent } from '@shared/ui';
import { storyPromotions, storyWeaponIds, storyWeaponName, type StoryRewardChoice } from '../model/story-rewards';

@Component({
  selector: 'ro-story-reward',
  imports: [RoButtonDirective, RoWindowComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ro-window
      [windowTitle]="(promotions().length ? 'Elige tu 2nd job' : 'Historia superada') | translate"
      [closable]="canCancel()" [closeLabel]="'Cancelar' | translate" (closed)="cancelled.emit()">
      @if (canCancel()) {
        <p>{{ 'Otro personaje de tu cuenta ya ha superado esta historia. Si la saltas, te llevas su recompensa como si la hubieras superado, pero sin EXP.' | translate }}</p>
      }
      <div class="choices">
        @for (job of promotions(); track job.id) {
          <button roButton type="button" (click)="chosen.emit({ promotion: job.id })">{{ job.name | translate }}</button>
        }
        @for (id of weapons(); track id) {
          <button roButton type="button" (click)="chosen.emit({ weapon: id })">{{ weaponName(id) | translate }}</button>
        }
        @if (!promotions().length && !weapons().length) {
          <button roButton type="button" variant="primary" (click)="chosen.emit({})">
            {{ (canCancel() ? 'Saltar historia' : 'Continuar') | translate }}
          </button>
        }
      </div>
    </ro-window>
  `,
  styles: `.choices { display: flex; flex-wrap: wrap; gap: 8px; }`,
})
export class StoryRewardComponent {
  readonly stageId = input.required<string>();
  readonly character = input.required<Character>();
  readonly canCancel = input(false);
  readonly chosen = output<StoryRewardChoice>();
  readonly cancelled = output<void>();

  protected readonly promotions = computed(() => storyPromotions(this.character(), this.stageId()));
  protected readonly weapons = computed(() => storyWeaponIds(this.character(), this.stageId()));
  protected readonly weaponName = storyWeaponName;
}
