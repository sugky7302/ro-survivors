import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslatePipe } from '@web/adapters/locale';

/** 提供戰鬥 HUD 右下角的角色資訊開關。快捷鍵由戰鬥頁處理。 */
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
      aria-keyshortcuts="C"
      [attr.aria-label]="'battle.stats.button' | translate"
      [title]="'battle.stats.button' | translate"
      [attr.aria-expanded]="open()"
      (click)="toggle.emit()"
    >
      <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="currentColor">
        <circle cx="12" cy="7" r="5" />
        <path d="M3 21v-1a9 7 0 0 1 18 0v1z" />
      </svg>
      <kbd aria-hidden="true">C</kbd>
    </button>
  `,
  styles: `
    :host {
      display: contents;
    }

    .hud-stats-btn {
      position: absolute;
      right: max(12px, env(safe-area-inset-right));
      bottom: max(12px, env(safe-area-inset-bottom));
      display: flex;
      justify-content: center;
      width: 46px;
      height: 46px;
      align-items: center;
      padding: 0;
      border: 1px solid var(--ro-border);
      border-radius: 10px;
      background: var(--hud-panel);
      box-shadow: var(--hud-shadow);
      color: var(--ro-blue-3);
      font: inherit;
      font-size: var(--fs-xs);
      font-weight: 800;
      cursor: pointer;
      pointer-events: auto;
    }

    /* 窄螢幕的技能列與道具列可能占滿整行。 */
    @media (max-width: 540px) {
      .hud-stats-btn { bottom: max(108px, env(safe-area-inset-bottom)); }
    }

    .hud-stats-btn:focus-visible { outline: 2px solid var(--ro-blue-3); outline-offset: 2px; }
    .hud-stats-btn[aria-expanded="true"],
    .hud-stats-btn:hover { background: var(--ro-surface); }
    .hud-stats-btn kbd {
      position: absolute;
      right: 1px;
      bottom: 1px;
      padding: 0 3px;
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
