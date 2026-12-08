import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import type { Character } from '@entities/character';
import { BattleLabelPipe, TranslatePipe } from '@shared/lib/i18n';
import { RoButtonDirective, RoWindowComponent } from '@shared/ui';
import { storyPromotions, storyWeaponIds, storyWeaponName, type StoryRewardChoice } from '../model/story-rewards';

@Component({
  selector: 'ro-story-reward',
  imports: [RoButtonDirective, RoWindowComponent, TranslatePipe, BattleLabelPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ro-window
      [windowTitle]="(promotions().length ? 'global.storyReward.choosePromotion' : 'global.storyReward.completed') | translate"
      [closable]="canCancel()" [closeLabel]="'global.storyReward.cancel' | translate" (closed)="cancelled.emit()">
      @if (canCancel()) {
        <p>{{ 'global.storyReward.skipDescription' | translate }}</p>
      }
      <div class="choices">
        @for (job of promotions(); track job.id) {
          <button roButton type="button" (click)="chosen.emit({ promotion: job.id })">{{ canCancel() ? (job.name | translate) : (job.name | battleLabel) }}</button>
        }
        @for (id of weapons(); track id) {
          <button roButton type="button" (click)="chosen.emit({ weapon: id })">{{ canCancel() ? (weaponName(id) | translate) : (weaponName(id) | battleLabel) }}</button>
        }
        @if (!promotions().length && !weapons().length) {
          <button roButton type="button" variant="primary" (click)="chosen.emit({})">
            {{ (canCancel() ? 'global.storyReward.skip' : 'global.storyReward.continue') | translate }}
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
