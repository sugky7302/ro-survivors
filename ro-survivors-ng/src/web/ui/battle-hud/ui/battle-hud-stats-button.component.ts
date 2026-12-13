import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslatePipe } from '@web/adapters/locale';

/**
 * 戰鬥 HUD 左上角「角色資訊」小按鈕（使用者 2026-12-08）。
 *
 * 按鈕原本寫在 `battle-hud.component` 的樣式裡，會讓該元件的樣式預算超標；
 * 獨立成元件後樣式各自計算，畫面完全不變（host 用 `display: contents`，
 * 按鈕仍然是 `.basic-info` 這個直向 flex 容器的直接排版項目）。
 */
@Component({
  selector: 'battle-hud-stats-button',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'hud-stats-button-host' },
  template: `
    <button
      type="button"
      id="hud-stats-btn"
      class="hud-stats-btn"
      data-testid="hud-stats-button"
      [attr.aria-expanded]="open()"
      (click)="toggle.emit()"
    >
      {{ 'battle.stats.button' | translate }} <kbd>C</kbd>
    </button>
  `,
  styles: `
    /* host 不產生盒子，按鈕維持原本在 .basic-info 裡的排版位置。 */
    :host {
      display: contents;
    }

    .hud-stats-btn {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 2px 8px;
      border: 1px solid var(--ro-border);
      border-radius: 999px;
      background: var(--hud-panel);
      box-shadow: var(--hud-shadow);
      color: var(--ro-blue-3);
      font: inherit;
      font-size: var(--fs-xs);
      font-weight: 800;
      cursor: pointer;
      pointer-events: auto;
    }

    .hud-stats-btn:hover { background: var(--ro-surface); }
    .hud-stats-btn kbd {
      padding: 0 4px;
      border: 1px solid var(--ro-line);
      border-radius: 5px;
      background: var(--ro-surface);
      font: inherit;
      font-size: 9px;
    }
  `,
})
export class BattleHudStatsButtonComponent {
  /** 視窗是否開啟（給 `aria-expanded`）。 */
  readonly open = input<boolean>(false);
  /** 按下按鈕時通知戰鬥頁開關視窗。 */
  readonly toggle = output<void>();
}
