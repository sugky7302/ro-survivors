import { afterNextRender, afterRenderEffect, ChangeDetectionStrategy, Component, computed, ElementRef, input, output, signal, viewChild } from '@angular/core';
import type { JobId } from '@game/jobs';
import { TranslatePipe } from '@web/adapters/locale';
import { RoButtonDirective, RoWindowComponent } from '@web/ui/controls';
import {
  PROMOTION_TRIAL_MATERIAL, promotionPracticeBranches, promotionTrialGear, type PromotionTrialReward,
} from '@game/stages';

const TrialStep = {
  Intro: 'intro', Dodge: 'dodge', Skill: 'skill', Cast: 'cast', Reward: 'reward',
} as const;

/** 試煉依序練習辨識危險位置、選技和施放，再開放領獎。 */
type TrialStep = (typeof TrialStep)[keyof typeof TrialStep];

/** 顯示轉職試煉交給玩家選擇的項目。 */
@Component({
  selector: 'ro-promotion-trial',
  imports: [TranslatePipe, RoButtonDirective, RoWindowComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #trial class="promotion-trial" aria-labelledby="promotion-trial-title"
      (cancel)="closeTrial($event)">
      <ro-window>
        <h1 id="promotion-trial-title">{{ 'global.promotionTrial.title' | translate: { job: (nameKey() | translate) } }}</h1>
        @switch (step()) {
          @case (steps.Intro) {
            <p>{{ 'global.promotionTrial.intro' | translate }}</p>
            <ul class="trial-branches">
              @for (branch of branches(); track branch.index; let first = $first) {
                <li>
                  <h2>{{ branch.nameKey | translate }}</h2>
                  @if (branch.descKey; as key) { <p>{{ key | translate }}</p> }
                  <ul class="trial-skills">
                    @for (skill of branch.skills; track skill.id) {
                      <li>{{ skill.nameKey | translate }}</li>
                    }
                  </ul>
                  <button roButton type="button" [attr.autofocus]="first ? '' : null"
                    (click)="start(branch.index)">{{ 'global.promotionTrial.practiceBranch' | translate: { branch: (branch.nameKey | translate) } }}</button>
                </li>
              }
            </ul>
          }
          @case (steps.Dodge) {
            <h2 tabindex="-1" data-trial-focus>{{ 'global.promotionTrial.dodgeTitle' | translate }}</h2>
            <p>{{ 'global.promotionTrial.dodgeHint' | translate }}</p>
            <div class="trial-actions">
              <button roButton type="button" (click)="missedDodge.set(true)">{{ 'global.promotionTrial.stay' | translate }}</button>
              <button roButton type="button" variant="primary" (click)="step.set(steps.Skill)">{{ 'global.promotionTrial.move' | translate }}</button>
            </div>
            <p aria-live="polite">{{ missedDodge() ? ('global.promotionTrial.tryAgain' | translate) : '' }}</p>
          }
          @case (steps.Skill) {
            <h2 tabindex="-1" data-trial-focus>{{ 'global.promotionTrial.skillTitle' | translate }}</h2>
            <p>{{ 'global.promotionTrial.skillHint' | translate }}</p>
            <ul class="trial-branches">
              @for (skill of practiceSkills(); track skill.id) {
                <li>
                  <h3>{{ skill.nameKey | translate }}</h3>
                  <p>{{ skill.descriptionKey | translate }}</p>
                  <button roButton type="button" (click)="chooseSkill(skill.id)">{{ 'global.promotionTrial.pickSkill' | translate: { skill: (skill.nameKey | translate) } }}</button>
                </li>
              }
            </ul>
          }
          @case (steps.Cast) {
            @if (chosenSkill(); as skill) {
              <h2 tabindex="-1" data-trial-focus>{{ 'global.promotionTrial.castTitle' | translate }}</h2>
              <p>{{ skill.descriptionKey | translate }}</p>
              <button roButton type="button" variant="primary" (click)="step.set(steps.Reward)">
                {{ 'global.promotionTrial.cast' | translate: { skill: (skill.nameKey | translate) } }}
              </button>
            }
          }
          @case (steps.Reward) {
            @let reward = gear();
            <h2 tabindex="-1" data-trial-focus>{{ 'global.promotionTrial.rewardTitle' | translate }}</h2>
            @if (chosenSkill(); as skill) {
              <p>{{ 'global.promotionTrial.targetHit' | translate: { skill: (skill.nameKey | translate) } }}</p>
            }
            <div class="trial-actions">
              <button roButton type="button" (click)="finished.emit('material')">
                {{ 'global.promotionTrial.material' | translate: { item: (material.nameKey | translate) } }}
              </button>
              <button roButton type="button" (click)="finished.emit('gear')">
                {{ 'global.promotionTrial.gear' | translate: {
                  item: (reward.nameKey | translate), tier: reward.item.tier, slot: (reward.slotKey | translate)
                } }}
              </button>
            </div>
          }
        }
        <div roWindowFooter class="trial-actions trial-footer">
          <button roButton type="button" (click)="closeTrial()">{{ 'global.promotionTrial.back' | translate }}</button>
          <button roButton type="button" (click)="finished.emit(undefined)">{{ 'global.promotionTrial.skip' | translate }}</button>
        </div>
      </ro-window>
    </dialog>
  `,
  styles: `
    dialog {
      width: min(46rem, calc(100vw - 2rem));
      max-height: calc(100dvh - 2rem);
      padding: 0;
      border: 0;
      overflow: auto;
      background: transparent;
      color: inherit;
      overscroll-behavior: contain;
    }
    dialog::backdrop { background: rgb(18 27 49 / 48%); overflow: hidden; overscroll-behavior: contain; }
    h1 { margin: 0 0 .5rem; font-size: 1.25rem; }
    h2, h3 { font-size: 1rem; margin: 0 0 .35rem; }
    .trial-branches { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr)); gap: .75rem; list-style: none; padding: 0; }
    .trial-branches > li { padding: .75rem; border: 1px solid var(--ro-border, #a8b8d0); border-radius: .5rem; }
    .trial-skills { margin: .5rem 0; padding-inline-start: 1.2rem; }
    .trial-actions { display: flex; gap: .5rem; flex-wrap: wrap; }
    .trial-footer {
      position: sticky;
      bottom: 0;
      justify-content: space-between;
      padding: .75rem;
      border-top: 1px solid var(--ro-border, #a8b8d0);
      background: var(--ro-panel, #fff);
    }
  `,
})
/** 呈現短試煉。分支選擇只用於預覽，職業與獎勵由外層故事結算保存。 */
export class PromotionTrialComponent {
  readonly promotion = input.required<JobId>();
  readonly nameKey = input.required<string>();
  readonly finished = output<PromotionTrialReward | undefined>();
  readonly cancelled = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('trial');
  private readonly branchIndex = signal<number | null>(null);
  private readonly skillId = signal<string | null>(null);
  protected readonly steps = TrialStep;
  protected readonly step = signal<TrialStep>(TrialStep.Intro);
  protected readonly missedDodge = signal(false);
  protected readonly material = PROMOTION_TRIAL_MATERIAL;
  protected readonly gear = computed(() => promotionTrialGear(this.promotion()));
  protected readonly branches = computed(() => promotionPracticeBranches(this.promotion()));
  protected readonly practiceSkills = computed(() =>
    this.branches().find(({ index }) => index === this.branchIndex())?.skills ?? []);
  protected readonly chosenSkill = computed(() => this.practiceSkills().find(({ id }) => id === this.skillId()));

  /** 讓瀏覽器管理模態對話框的焦點，切換步驟後將焦點移到新標題。 */
  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
    afterRenderEffect(() => {
      if (this.step() === TrialStep.Intro) return;
      this.dialog().nativeElement.querySelector<HTMLElement>('[data-trial-focus]')?.focus({ preventScroll: true });
    });
  }

  /** 關閉試煉並返回職業選擇。原生取消事件只處理目前的對話框。 */
  protected closeTrial(event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    this.dialog().nativeElement.close();
    this.cancelled.emit();
  }

  /** 依所選分支安排練習，角色仍保有日後選擇正式專精的權利。 */
  protected start(index: number): void {
    this.branchIndex.set(index);
    this.step.set(TrialStep.Dodge);
  }

  /** 選定本次練習技能後，進入標靶施放步驟。 */
  protected chooseSkill(id: string): void {
    this.skillId.set(id);
    this.step.set(TrialStep.Cast);
  }
}
