import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { PlayerPreferencesRepository } from '@web/adapters/player-settings';
import { formatCompactNumber } from '@web/shared/number-format';
import { TranslatePipe } from '@web/adapters/locale';
import { RoWindowComponent } from '@web/ui/controls';
import type { BattleStatWindowView } from '../model/battle-stat-window.view';

/**
 * 戰鬥中的角色資訊視窗：把每項數值拆成「角色自帶／裝備加成／局內加成／總計」四欄
 * （使用者 2026-12-08）。內容可捲動，關閉由按鈕、Esc 或 HUD 的快捷鍵 C 控制。
 */
@Component({
  selector: 'battle-stat-window',
  imports: [TranslatePipe, RoWindowComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ro-window
      class="stat-window"
      [windowTitle]="embedded() ? '' : ('battle.stats.title' | translate)"
      [closable]="!embedded()"
      [closeLabel]="'battle.stats.close' | translate"
      [width]="embedded() ? '100%' : 'min(660px, calc(100vw - 24px))'"
      [class.embedded]="embedded()"
      (closed)="close.emit()"
    >
      <p class="stat-sub" data-testid="battle-stat-sub">
        {{ view().characterName }} · {{ view().jobLabel }} · Lv {{ view().level }}
      </p>
      <div class="stat-scroll" data-testid="battle-stat-rows" tabindex="0" role="region"
        [attr.aria-label]="'battle.stats.title' | translate">
        <table class="stat-table">
          <thead>
            <tr>
              <th scope="col">{{ 'battle.stats.columnName' | translate }}</th>
              <th scope="col">{{ 'battle.stats.base' | translate }}</th>
              <th scope="col">{{ 'battle.stats.gear' | translate }}</th>
              <th scope="col">{{ 'battle.stats.run' | translate }}</th>
              <th scope="col">{{ 'battle.stats.total' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of view().rows; track row.key) {
              <tr [attr.data-stat]="row.key">
                <th scope="row">{{ ('battle.stats.' + row.key) | translate }}</th>
                <td [class.negative]="row.base < 0">{{ format(row.base, row.unit) }}</td>
                <td [class.positive]="row.gear > 0" [class.negative]="row.gear < 0">{{ format(row.gear, row.unit) }}</td>
                <td [class.positive]="row.run > 0" [class.negative]="row.run < 0">{{ format(row.run, row.unit) }}</td>
                <td class="total" [class.negative]="row.total < 0">{{ format(row.total, row.unit) }}</td>
              </tr>
              @if (row.key === 'damageMult' && view().damageSources?.length) {
                <tr class="damage-sources">
                  <td colspan="5">
                    @for (source of view().damageSources; track $index) {
                      <div><span>{{ source.label }}</span><b>{{ source.value }}</b></div>
                    }
                  </td>
                </tr>
              }
            }
            @if (view().attackSpeed; as speed) {
              <tr class="stat-attack-speed" data-stat="attackSpeed">
                <th scope="row">{{ 'battle.stats.attackSpeed' | translate }}</th>
                <td>{{ speed.base }}</td>
                <td [class.positive]="speed.gear.startsWith('+')" [class.negative]="speed.gearNegative">{{ speed.gear }}</td>
                <td [class.positive]="speed.run.startsWith('+')" [class.negative]="speed.runNegative">{{ speed.run }}</td>
                <td class="total">{{ speed.total }}</td>
              </tr>
            }
            @for (metric of view().metrics ?? []; track metric.label) {
              <tr class="stat-metric">
                <th scope="row">{{ metric.label | translate }}</th>
                <td colspan="4">{{ metric.value }}</td>
              </tr>
            }
          </tbody>
        </table>
        @if (view().timings?.length) {
          <table class="stat-table skill-times">
            <thead>
              <tr>
                <th scope="col">{{ 'battle.stats.skillSeconds' | translate }}</th>
                <th scope="col">{{ 'battle.stats.cast' | translate }}</th>
                <th scope="col">{{ 'battle.stats.action' | translate }}</th>
                <th scope="col">{{ 'battle.stats.cooldown' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (skill of view().timings; track $index) {
                <tr>
                  <th scope="row">{{ skill.name | translate }}</th>
                  @for (seconds of skill.seconds; track $index) { <td>{{ seconds }}</td> }
                </tr>
              }
            </tbody>
          </table>
        }
      </div>
      <p class="stat-hint">
        {{ 'battle.stats.hint' | translate }}
        @if (view().attackSpeed) { {{ 'battle.stats.attackSpeedHint' | translate }} }
      </p>
    </ro-window>
  `,
  styles: `
    :host {
      display: block;
      pointer-events: auto;
    }

    .stat-window { max-inline-size: 100%; }
    .stat-window.embedded { box-shadow: none; border: 0; }
    .embedded .stat-scroll { max-block-size: 20dvh; touch-action: pan-x pan-y; }

    .stat-sub {
      margin: 0 0 6px;
      font-size: var(--fs-sm);
      font-weight: 800;
      color: var(--ro-blue-3);
    }

    /* 內容可捲動：矮視窗或小螢幕也不會超出畫面。 */
    .stat-scroll {
      max-height: min(46vh, 340px);
      overflow-y: auto;
      overflow-x: auto;
      overscroll-behavior: contain;
      border: 1px solid var(--ro-line);
      border-radius: 10px;
      background: var(--ro-surface);
    }

    .stat-table {
      width: 100%;
      border-collapse: collapse;
      font-size: var(--fs-sm);
      font-variant-numeric: tabular-nums;
    }

    .stat-table th,
    .stat-table td {
      padding: 4px 8px;
      text-align: right;
      white-space: nowrap;
    }

    .skill-times { margin-top: 8px; }
    .stat-table.skill-times th { white-space: normal; overflow-wrap: anywhere; }

    .stat-table thead th {
      position: sticky;
      top: 0;
      background: light-dark(#e8f0ff, var(--ro-panel-2));
      color: var(--ro-blue-3);
      font-weight: 900;
      border-bottom: 1px solid var(--ro-line);
    }

    .stat-table thead th:first-child,
    .stat-table tbody th {
      text-align: left;
    }

    .stat-table tbody tr + tr th,
    .stat-table tbody tr + tr td {
      border-top: 1px solid light-dark(#eef2fa, var(--ro-line));
    }

    .stat-table tbody th {
      font-weight: 800;
      color: var(--ro-blue-3);
    }

    .stat-table td {
      color: var(--ro-text);
    }

    .stat-table .stat-metric th,
    .stat-table .stat-metric td {
      white-space: normal;
    }

    /* 攻擊速度的總計可能帶溢出倍率，允許換行避免截字。 */
    .stat-table .stat-attack-speed td {
      white-space: normal;
    }

    .stat-table .damage-sources td {
      background: var(--ro-surface);
      white-space: normal;
      font-size: var(--fs-xs);
      text-align: left;
      padding-inline-start: 1.5em;
    }
    .damage-sources div { display: flex; justify-content: space-between; gap: 12px; padding-block: 2px; }
    .damage-sources b { white-space: nowrap; font-variant-numeric: tabular-nums; }
    .damage-sources div:last-child { color: var(--ro-blue-3); font-weight: 800; }

    .stat-table td.positive {
      color: light-dark(#1d7a45, var(--success));
    }

    .stat-table td.negative {
      color: light-dark(#b42318, var(--danger));
    }

    .stat-table td.total {
      font-weight: 900;
      color: light-dark(#1d2d57, var(--ro-blue-3));
    }

    .stat-hint {
      margin: 6px 0 0;
      font-size: var(--fs-xs);
      color: var(--ro-muted);
    }
  `,
})
export class BattleStatWindowComponent {
  private readonly preferences = inject(PlayerPreferencesRepository);
  readonly view = input.required<BattleStatWindowView>();
  /** 窄版抽屜提供視窗標題及關閉操作。 */
  readonly embedded = input(false);
  readonly close = output<void>();

  /** 保留百分比和素質點的精度，依設定縮寫一萬以上的數值。 */
  protected format(value: number, unit: 'flat' | 'percent'): string {
    if (unit === 'percent') return `${value}%`;
    const display = this.preferences.preferences().numberDisplay;
    return display === 'compact' && Math.abs(value) >= 10_000
      ? formatCompactNumber(value, display)
      : String(value);
  }
}
