import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import type { Character } from '@entities/character';
import type { JobId } from '@entities/job';
import { BattleLabelPipe, TranslatePipe } from '@shared/lib/i18n';
import { RoButtonDirective, RoWindowComponent } from '@shared/ui';
import { promotionTrialAvailable, type PromotionTrialReward } from '../model/promotion-trial';
import { storyPromotions, storyWeaponIds, storyWeaponName, type StoryRewardChoice } from '../model/story-rewards';
import { PromotionTrialComponent } from './promotion-trial.component';

@Component({
  selector: 'ro-story-reward',
  imports: [RoButtonDirective, RoWindowComponent, TranslatePipe, BattleLabelPipe, PromotionTrialComponent],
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
          <button roButton type="button" (click)="choosePromotion(job.id)">{{ canCancel() ? (job.name | translate) : (job.name | battleLabel) }}</button>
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
    @if (trialPromotion(); as job) {
      <ro-promotion-trial [promotion]="job.id" [nameKey]="job.name"
        (cancelled)="trialJob.set(null)" (finished)="finishPromotion(job.id, $event)" />
    }
  `,
  styles: `.choices { display: flex; flex-wrap: wrap; gap: 8px; }`,
})
/** 顯示故事獎勵，並在合格的轉職選擇後開啟可跳過的試煉。 */
export class StoryRewardComponent {
  readonly stageId = input.required<string>();
  readonly character = input.required<Character>();
  readonly canCancel = input(false);
  readonly chosen = output<StoryRewardChoice>();
  readonly cancelled = output<void>();

  protected readonly promotions = computed(() => storyPromotions(this.character(), this.stageId()));
  protected readonly trialJob = signal<JobId | null>(null);
  protected readonly trialPromotion = computed(() => this.promotions().find(({ id }) => id === this.trialJob()));
  protected readonly weapons = computed(() => storyWeaponIds(this.character(), this.stageId()));
  protected readonly weaponName = storyWeaponName;

  /** 先檢查試煉資格，再進入試煉或沿用原本的轉職結算。 */
  protected choosePromotion(promotion: JobId): void {
    if (promotionTrialAvailable(this.character(), this.stageId())) this.trialJob.set(promotion);
    else this.finishPromotion(promotion);
  }

  /** 跳過或完成後，將選擇送到共用故事結算。 */
  protected finishPromotion(promotion: JobId, trialReward?: PromotionTrialReward): void {
    this.chosen.emit({ promotion, ...(trialReward && { trialReward }) });
  }
}
