/**
 * 獨立難度設定視窗（將 DifficultyPanelComponent 包裝於 ro-window 供廣場或遠征準備呼叫）。
 */

import { ChangeDetectionStrategy, Component, inject, input, model, output } from '@angular/core';
import { DEFAULT_DIFFICULTY, type DifficultyConfig } from '@game/stages';
import { TranslatePipe } from '@web/adapters/locale';
import { RoButtonDirective, RoWindowComponent } from '@web/ui/controls';
import { DifficultyRepository } from '@web/adapters/difficulty';
import { DifficultyPanelComponent } from './difficulty-panel.component';

/** 管理選關流程中的難度對話框與設定存取。 */
@Component({
  selector: 'ro-difficulty-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoWindowComponent, RoButtonDirective, DifficultyPanelComponent, TranslatePipe],
  template: `
    <ro-window
      class="diff-window"
      [windowTitle]="'stage.difficulty.title' | translate"
      [closable]="true"
      [closeLabel]="cancelLabel() | translate"
      (closed)="closed.emit()"
    >
      <ro-difficulty-panel
        [(config)]="config"
        [stageTier]="stageTier()" [entryId]="entryId()" [hasBoss]="hasBoss()"
        [solo]="solo()"
      />

      <div roWindowFooter class="btn-row pad">
        <button type="button" roButton data-action="cancel" (click)="closed.emit()">
          {{ cancelLabel() | translate }}
        </button>
        <span class="spacer"></span>
        <button type="button" roButton variant="primary" data-action="confirm" (click)="onConfirm()">
          {{ confirmLabel() | translate }}
        </button>
      </div>
    </ro-window>
  `,
  styles: `
    .diff-window {
      width: min(580px, calc(100vw - 24px));
      max-height: calc(100dvh - 24px);
    }
  `,
})
export class DifficultyDialogComponent {
  private readonly repo = inject(DifficultyRepository);

  readonly config = model<DifficultyConfig>({ ...DEFAULT_DIFFICULTY, pace: 1, bank: 0, easy: 0 });
  readonly entryId = input('');
  readonly hasBoss = input(true);
  readonly stageTier = input<number>(3);
  readonly solo = input<boolean>(true);
  /** 使用者 2026-12-08：遠征（選關）按下「出發」後跳出的難度選單，按鈕改為「出發／取消」。 */
  readonly confirmLabel = input<string>('stage.difficulty.save');
  readonly cancelLabel = input<string>('global.close');

  readonly confirmed = output<DifficultyConfig>();
  readonly closed = output<void>();

  /** 只在玩家確認時保存難度與跨局偏好。 */
  onConfirm(): void {
    const saved = this.repo.save(this.config(), this.solo());
    this.config.set(saved);
    this.confirmed.emit(saved);
  }
}
