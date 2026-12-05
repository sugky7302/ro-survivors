/**
 * 角色面板 — 素質狀態分頁（#cp-tab-stats）。
 * 包含六角 SVG 屬性雷達圖、STR/AGI/VIT/INT/DEX/LUK 逐點／右鍵 +10 配點、剩餘點數、右側實戰衍生屬性與一鍵重置。
 */

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import type { AccountStash } from '@entities/account-stash';
import {
  PRIMARY_STATS,
  STAT_MINIMUM,
  canRaiseStat,
  initialStats,
  remainingStatPoints,
  statUpgradeCost,
  type Character,
  type PrimaryStat,
} from '@entities/character';
import { TranslatePipe } from '@shared/lib/i18n';
import { RoButtonDirective } from '@shared/ui';
import { computeDerivedCombatStats } from '../model/character-panel.rules';

const STAT_LABELS: Readonly<Record<PrimaryStat, string>> = {
  str: 'STR',
  agi: 'AGI',
  vit: 'VIT',
  int: 'INT',
  dex: 'DEX',
  luk: 'LUK',
};

@Component({
  selector: 'ro-stats-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoButtonDirective, TranslatePipe],
  template: `
    <div class="status-layout">
      <section class="status-box">
        <div class="box-title">{{ 'Estadísticas' | translate }}</div>

        <div class="radar">
          <svg viewBox="0 0 200 180" aria-hidden="true">
            <polygon [attr.points]="gridPolygon(1)" class="radar-grid" />
            <polygon [attr.points]="gridPolygon(0.66)" class="radar-grid" />
            <polygon [attr.points]="gridPolygon(0.33)" class="radar-grid" />
            <polygon [attr.points]="valuePolygon()" class="radar-fill" />
            @for (axis of radarLabels(); track axis.stat) {
              <text [attr.x]="axis.x" [attr.y]="axis.y" class="radar-label" text-anchor="middle">
                {{ axis.label }}
              </text>
            }
          </svg>
        </div>

        <div class="prim-list">
          @for (row of primaryRows(); track row.stat) {
            <div class="prim-row" [attr.data-stat]="row.stat">
              <span class="prim-name">{{ row.label }}</span>
              <b class="prim-val">{{ row.value }}</b>
              <span class="prim-cost">({{ row.cost }})</span>
              <button
                type="button"
                roButton
                size="small"
                [disabled]="!row.canDecrease"
                (click)="adjustStat.emit({ stat: row.stat, delta: -1 })"
                (contextmenu)="onMinusContextMenu($event, row.stat)"
              >
                −
              </button>
              <button
                type="button"
                roButton
                size="small"
                variant="primary"
                [disabled]="!row.canIncrease"
                (click)="adjustStat.emit({ stat: row.stat, delta: 1 })"
                (contextmenu)="onPlusContextMenu($event, row.stat)"
              >
                +
              </button>
            </div>
          }
        </div>

        <div class="status-left">
          <span>{{ 'Puntos restantes:' | translate }}</span>
          <b>{{ pointsLeft() }}</b>
        </div>
      </section>

      <section class="status-box">
        <div class="box-title">{{ 'En partida' | translate }}</div>
        <div class="stat-grid">
          <div class="derived-item"><span>HP</span><b>{{ derived().maxHp }}</b></div>
          <div class="derived-item"><span>ATK</span><b>{{ derived().atk }}</b></div>
          <div class="derived-item"><span>MATK</span><b>{{ derived().matk }}</b></div>
          <div class="derived-item"><span>DEF</span><b>{{ derived().def }}</b></div>
          <div class="derived-item">
            <span>{{ 'Reducción de daño' | translate }}</span>
            <b>{{ derived().damageReductionPct }}%</b>
          </div>
          <div class="derived-item">
            <span>{{ 'Crítico' | translate }}</span>
            <b>{{ derived().critChancePct }}%</b>
          </div>
          <div class="derived-item">
            <span>{{ 'Daño crítico' | translate }}</span>
            <b>{{ derived().critMultPct }}%</b>
          </div>
          <div class="derived-item">
            <span>FLEE</span>
            <b>{{ derived().fleePct }}%</b>
          </div>
          <div class="derived-item">
            <span>{{ 'Celeridad' | translate }}</span>
            <b>{{ derived().haste }}</b>
          </div>
          <div class="derived-item">
            <span>CAST</span>
            <b>{{ derived().castHaste }}</b>
          </div>
          <div class="derived-item">
            <span>{{ 'Área' | translate }}</span>
            <b>{{ derived().areaMultPct }}%</b>
          </div>
          <div class="derived-item">
            <span>SPD</span>
            <b>{{ derived().speedMultPct }}%</b>
          </div>
          <div class="derived-item">
            <span>{{ 'Regeneración' | translate }}</span>
            <b>{{ derived().regen }}/s</b>
          </div>
          <div class="derived-item">
            <span>{{ 'Descubrimiento' | translate }}</span>
            <b>+{{ derived().discoveryPct }}%</b>
          </div>
        </div>
      </section>
    </div>

    <div class="btn-row cp-reset-row">
      <span class="muted">
        {{ '+: subir · Clic derecho en +: subir 10 · −: bajar' | translate }}
      </span>
      <span class="spacer"></span>
      <button
        type="button"
        roButton
        size="small"
        [disabled]="!canReset()"
        (click)="resetStats.emit()"
      >
        {{ 'Reiniciar estadísticas' | translate }}
      </button>
    </div>
  `,
  styles: `
    .status-layout {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      align-items: start;
    }

    .status-box {
      padding: 10px 12px;
      border-radius: 12px;
      background: #fff;
      border: 1px solid var(--ro-line);
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .box-title {
      font-weight: 900;
      color: var(--ro-blue-3);
      font-size: var(--fs-sm);
      border-bottom: 1px solid var(--ro-line);
      padding-bottom: 4px;
    }

    .radar {
      display: flex;
      justify-content: center;
    }

    .radar svg {
      width: 190px;
      height: 168px;
    }

    .radar-grid {
      fill: none;
      stroke: var(--ro-line);
      stroke-width: 1;
    }

    .radar-fill {
      fill: rgba(58, 91, 180, 0.25);
      stroke: var(--ro-blue-2);
      stroke-width: 2;
    }

    .radar-label {
      font-size: 11px;
      font-weight: 900;
      fill: var(--ro-blue-3);
    }

    .prim-list {
      display: flex;
      flex-direction: column;
      gap: 5px;
    }

    .prim-row {
      display: grid;
      grid-template-columns: 44px 36px 40px auto auto;
      align-items: center;
      gap: 6px;
      padding: 4px 6px;
      border-radius: 8px;
      background: var(--ro-panel);
      border: 1px solid var(--ro-line);
    }

    .prim-name {
      font-weight: 900;
      color: var(--ro-blue-3);
      font-size: var(--fs-sm);
    }

    .prim-val {
      text-align: right;
      font-size: var(--fs-md);
      color: var(--ro-text);
    }

    .prim-cost {
      font-size: var(--fs-xs);
      color: var(--ro-muted);
    }

    .status-left {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-top: 6px;
      border-top: 1px solid var(--ro-line);
      font-size: var(--fs-sm);
      color: var(--ro-blue-3);
    }

    .stat-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 6px;
    }

    .derived-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 6px 8px;
      border-radius: 8px;
      background: var(--ro-panel);
      border: 1px solid var(--ro-line);
      font-size: var(--fs-xs);
    }

    .derived-item span {
      color: var(--ro-muted);
      font-weight: 700;
    }

    .derived-item b {
      color: var(--ro-blue-3);
      font-size: var(--fs-sm);
    }

    .cp-reset-row {
      margin-top: 10px;
      align-items: center;
    }

    .muted {
      font-size: var(--fs-xs);
      color: var(--ro-muted);
    }

    @media (max-width: 720px) {
      .status-layout {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class StatsTabComponent {
  readonly character = input.required<Character>();
  readonly stash = input.required<AccountStash>();

  readonly adjustStat = output<{ readonly stat: PrimaryStat; readonly delta: number }>();
  readonly resetStats = output<void>();

  readonly pointsLeft = computed(() =>
    remainingStatPoints(this.character().level, this.character().stats),
  );

  readonly derived = computed(() =>
    computeDerivedCombatStats(this.character(), this.stash()),
  );

  readonly canReset = computed(() => {
    const char = this.character();
    return remainingStatPoints(char.level, initialStats()) !== remainingStatPoints(char.level, char.stats);
  });

  readonly primaryRows = computed(() => {
    const char = this.character();
    return PRIMARY_STATS.map((stat) => {
      const value = char.stats[stat];
      return {
        stat,
        label: STAT_LABELS[stat],
        value,
        cost: statUpgradeCost(value),
        canIncrease: canRaiseStat(char.level, char.stats, stat),
        canDecrease: value > STAT_MINIMUM,
      };
    });
  });

  readonly radarLabels = computed(() =>
    PRIMARY_STATS.map((stat, idx) => {
      const angle = -Math.PI / 2 + (idx * Math.PI * 2) / 6;
      return {
        stat,
        label: STAT_LABELS[stat],
        x: 100 + Math.cos(angle) * 78,
        y: 92 + Math.sin(angle) * 72 + 4,
      };
    }),
  );

  gridPolygon(scale: number): string {
    return PRIMARY_STATS.map((_, idx) => {
      const angle = -Math.PI / 2 + (idx * Math.PI * 2) / 6;
      const x = 100 + Math.cos(angle) * 62 * scale;
      const y = 92 + Math.sin(angle) * 62 * scale;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
  }

  valuePolygon(): string {
    const stats = this.character().stats;
    const maxVal = Math.max(25, ...PRIMARY_STATS.map((s) => stats[s]));
    return PRIMARY_STATS.map((stat, idx) => {
      const ratio = Math.min(1, Math.max(0.08, stats[stat] / maxVal));
      const angle = -Math.PI / 2 + (idx * Math.PI * 2) / 6;
      const x = 100 + Math.cos(angle) * 62 * ratio;
      const y = 92 + Math.sin(angle) * 62 * ratio;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
  }

  onPlusContextMenu(event: MouseEvent, stat: PrimaryStat): void {
    event.preventDefault();
    this.adjustStat.emit({ stat, delta: 10 });
  }

  onMinusContextMenu(event: MouseEvent, stat: PrimaryStat): void {
    event.preventDefault();
    this.adjustStat.emit({ stat, delta: -10 });
  }
}
