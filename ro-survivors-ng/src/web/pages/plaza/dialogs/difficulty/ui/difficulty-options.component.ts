/** 遠征畫面底部的出征選項：節奏、選卡時間、累積升級與簡單模式。 */
import { ChangeDetectionStrategy, Component, computed, inject, model } from '@angular/core';
import {
  DEFAULT_DIFFICULTY, DIFFICULTY_PACE_OPTIONS, DIFFICULTY_PICK_RANGE, applyEasyPreset, clearTier3Modifiers,
  normalizeDifficulty, type DifficultyConfig, type DifficultyPace,
} from '@game/stages';
import { RoButtonDirective } from '@web/ui/controls';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';

/** 節奏、選卡時間與兩個旗標，變更直接寫回難度設定。 */
@Component({
  selector: 'ro-difficulty-options',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, RoButtonDirective],
  template: `
    <h3>{{ 'stage.difficulty.options' | translate }}</h3>
    <div class="opt-group" role="group" [attr.aria-label]="'stage.difficulty.pace' | translate">
      <span class="opt-lbl">{{ 'stage.difficulty.pace' | translate }}</span>
      <div class="seg-pills">
        @for (p of paceOptions; track p) {
          <button type="button" roButton size="small" [active]="pace() === p" [attr.aria-pressed]="pace() === p"
            [attr.data-pace]="p" (click)="setPace(p)">×{{ p }}</button>
        }
      </div>
    </div>
    <div class="opt-group" role="group" [attr.aria-label]="'stage.difficulty.pickerTime' | translate">
      <span class="opt-lbl">{{ 'stage.difficulty.pickerTime' | translate }}</span>
      <div class="seg-pills">
        @for (pk of pickOptions; track pk) {
          <button type="button" roButton size="small" [active]="pick() === pk" [attr.aria-pressed]="pick() === pk"
            [attr.data-pick]="pk" (click)="setPick(pk)">{{ pk }}</button>
        }
      </div>
    </div>
    <label class="check-opt">
      <input data-flag="bank" type="checkbox" [checked]="config().bank === 1" (change)="toggleBank($event)" />
      <span>{{ 'stage.difficulty.bankedLevels' | translate }}</span>
    </label>
    <label class="check-opt" [title]="'stage.difficulty.easyBalance' | translate">
      <input data-flag="easy" type="checkbox" [attr.aria-description]="'stage.difficulty.easyBalance' | translate"
        [checked]="config().easy === 1" (change)="toggleEasy($event)" />
      <span>{{ 'stage.difficulty.easy' | translate }}</span>
    </label>
  `,
  styles: `
    :host { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; font-size: var(--fs-md); }
    h3 { display: none; }
    .opt-group, .check-opt { display: inline-flex; align-items: center; gap: 5px; font-weight: 800; }
    .seg-pills {
      display: inline-flex; border: 1px solid var(--ro-line); border-radius: 999px; background: var(--ro-surface);
    }
    .seg-pills .ro-btn.small {
      margin: 0; border: 0; border-radius: 999px; padding: 3px 8px; background: none; color: inherit;
      box-shadow: none; text-shadow: none; min-height: 24px;
    }
    .seg-pills .ro-btn.active { background: var(--ro-blue-fill); color: white; }
    .check-opt { cursor: pointer; }
    input { margin: 0; width: 16px; height: 16px; accent-color: var(--ro-blue-fill); }
    @media (max-width: 720px) {
      :host {
        padding: 9px; border-radius: 10px; background: var(--ro-surface); border: 1px solid var(--ro-line);
      }
      h3 { display: block; margin: 0; flex-basis: 100%; color: var(--ro-blue-3); font-size: var(--fs-lg); }
      .seg-pills .ro-btn.small { min-height: 30px; }
      .check-opt { min-height: 28px; }
    }
  `,
})
export class DifficultyOptionsComponent {
  /** 預載出征選項與簡單模式說明所需的語系。 */
  constructor() {
    void inject(TranslateService).preloadDomains(['settings', 'stage']);
  }

  readonly config = model<DifficultyConfig>({ ...DEFAULT_DIFFICULTY, pace: 1, bank: 0, easy: 0 });
  protected readonly paceOptions = DIFFICULTY_PACE_OPTIONS;
  protected readonly pickOptions = [DIFFICULTY_PICK_RANGE.min, DIFFICULTY_PICK_RANGE.max] as const;
  protected readonly pace = computed<DifficultyPace>(() => this.config().pace ?? 1);
  protected readonly pick = computed<number>(() => this.config().pick ?? DIFFICULTY_PICK_RANGE.min);

  /** 保留未調整的選項，並在回傳前套用單機設定範圍。 */
  private patch(next: object): void {
    this.config.set(normalizeDifficulty({ ...this.config(), ...next } as unknown as Record<string, unknown>, true));
  }

  /** 只調整模擬時間推進速度。 */
  protected setPace(pace: DifficultyPace): void { this.patch({ pace }); }

  /** 調整選卡時間，不變更敵人強度。 */
  protected setPick(pick: number): void { this.patch({ pick }); }

  /** 更新累積升級偏好。 */
  protected toggleBank(event: Event): void {
    this.patch({ bank: (event.target as HTMLInputElement | null)?.checked ? 1 : 0 });
  }

  /** 切換簡單模式時清除互斥的誓約。 */
  protected toggleEasy(event: Event): void {
    const checked = (event.target as HTMLInputElement | null)?.checked ? 1 : 0;
    const base = { ...this.config(), easy: checked as 0 | 1 };
    const next = checked === 1 ? clearTier3Modifiers(applyEasyPreset(base)) : base;
    this.config.set(normalizeDifficulty(next as unknown as Record<string, unknown>, true));
  }
}
