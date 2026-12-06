/**
 * 角色面板 — 素質狀態分頁（#cp-tab-stats）。
 * 包含六角 SVG 屬性雷達圖、STR/AGI/VIT/INT/DEX/LUK 逐點／右鍵 +10 配點、剩餘點數、右側實戰衍生屬性與一鍵重置。
 */

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import type { AccountStash } from '@entities/account-stash';
import {
  PRIMARY_STATS,
  STAT_MINIMUM,
  STAT_MAXIMUM,
  canRaiseStat,
  castTimeSeconds,
  initialStats,
  remainingStatPoints,
  statUpgradeCost,
  type Character,
  type PrimaryStat,
} from '@entities/character';
import { TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { RoButtonDirective } from '@shared/ui';
import { computeCharacterStats } from '../model/character-panel.rules';

const STAT_LABELS: Readonly<Record<PrimaryStat, string>> = {
  str: 'STR',
  agi: 'AGI',
  vit: 'VIT',
  int: 'INT',
  dex: 'DEX',
  luk: 'LUK',
};

interface DerivedRowVm {
  readonly labelKey: string;
  readonly text: string;
}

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
            <polygon [attr.points]="gridPolygon(2 / 3)" class="radar-grid" />
            <polygon [attr.points]="gridPolygon(1 / 3)" class="radar-grid" />
            <polygon [attr.points]="valuePolygon(true)" class="radar-total" />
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
              <b class="prim-val">{{ row.value }}<i class="prim-bonus" [class.show]="row.equipBonus > 0"> +{{ row.equipBonus }}</i></b>
              <span class="prim-cost">{{ row.canIncrease ? (('coste' | translate) + ' ' + row.cost) : ('máx.' | translate) }}</span>
              <button
                type="button"
                roButton
                size="small"
                [disabled]="!row.canDecrease"
                (click)="applyAdjustment(row.stat, -1)"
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
                (click)="applyAdjustment(row.stat, 1)"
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
          @for (row of derivedList(); track row.labelKey) {
            <div class="derived-item">
              <span>{{ row.labelKey | translate }}</span>
              <b>{{ row.text }}</b>
            </div>
          }
        </div>
      </section>
    </div>

    <div class="stat-strip">
      @for (row of summaryStrip(); track row.labelKey) {
        <div class="stat-chip"><span>{{ row.labelKey | translate }}</span><b>{{ row.text }}</b></div>
      }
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
        (click)="onReset()"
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

    .radar-total {
      fill: var(--ro-blue-2);
      fill-opacity: 0.35;
      stroke: var(--ro-line);
      stroke-width: 1;
    }

    .derived-item .up { color: var(--ro-green, #25662c); }
    .derived-item .down { color: var(--ro-red, #9c2d35); }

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

    .prim-bonus {
      font-style: normal;
      font-size: var(--fs-xs);
      color: var(--ro-green);
      font-weight: 900;
      display: none;
    }

    .prim-bonus.show {
      display: inline;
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

    .stat-strip {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 6px;
      margin-top: 10px;
    }

    .stat-chip {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 4px 8px;
      border-radius: 8px;
      background: var(--ro-panel);
      border: 1px solid var(--ro-line);
      font-size: var(--fs-xs);
    }

    .stat-chip span {
      color: var(--ro-muted);
      font-weight: 700;
    }

    .stat-chip b {
      color: var(--ro-blue-3);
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
  private readonly i18n = inject(TranslateService);

  readonly character = input.required<Character>();
  readonly stash = input.required<AccountStash>();

  readonly adjustStat = output<{ readonly stat: PrimaryStat; readonly delta: number }>();
  readonly resetStats = output<void>();

  readonly pointsLeft = computed(() =>
    remainingStatPoints(this.character().level, this.character().stats),
  );

  private readonly totals = computed(() => computeCharacterStats(this.character(), this.stash()));
  readonly derived = computed(() => this.totals().derived);

  readonly derivedList = computed<readonly DerivedRowVm[]>(() => {
    const d = this.derived();
    const rawHaste = d.haste;
    const hasteText = Math.round(rawHaste * 1000) / 10;
    const coolPct = rawHaste > 0 ? Math.round((1 - 1 / (1 + rawHaste)) * 1000) / 10 : 0;
    const dex = this.totals().primary.dex;
    const castHaste = d.castHaste;
    const singleCast = castTimeSeconds(2, 'single', dex, castHaste);
    const areaCast = castTimeSeconds(5, 'area', dex, castHaste);
    const fmtSec = (v: number): string => (v > 0 ? `${Math.round(v * 100) / 100} s` : this.i18n.translate('instantáneo'));
    return [
      { labelKey: 'HP máximo', text: `${d.maxHp}` },
      { labelKey: 'Regeneración', text: `${d.regen} HP/s` },
      { labelKey: 'ATK cuerpo a cuerpo', text: `${d.atk} (×${d.powerMelee})` },
      { labelKey: 'ATK a distancia', text: `${d.atkRanged} (×${d.powerRanged})` },
      { labelKey: 'MATK', text: `${d.matk} (×${d.powerMagic})` },
      { labelKey: 'Celeridad', text: `${hasteText} (-${coolPct}% ${this.i18n.translate('de enfriamiento')})` },
      { labelKey: 'Crítico', text: `${d.critChancePct}%` },
      { labelKey: 'Casteo máx. (un objetivo)', text: fmtSec(singleCast) },
      { labelKey: 'Casteo máx. (zonal)', text: fmtSec(areaCast) },
    ];
  });

  readonly summaryStrip = computed<readonly DerivedRowVm[]>(() => {
    const d = this.derived();
    const pct = (v: number): string => `${Math.round(v)}%`;
    const rawHaste = d.haste;
    const coolInt = Math.round((1 - 1 / (1 + Math.max(0, rawHaste))) * 100);
    const rawCast = d.castHaste;
    const castCool = Math.round((1 - 1 / (1 + Math.max(0, rawCast))) * 100);
    const rows: DerivedRowVm[] = [
      { labelKey: 'HP', text: `${d.maxHp}` },
      { labelKey: 'Daño', text: `+${pct(d.damageMultPct - 100)}` },
      { labelKey: 'Celeridad', text: `${Math.round(rawHaste * 100)} (-${coolInt}% ${this.i18n.translate('de enfriamiento')})` },
      { labelKey: 'Velocidad', text: `+${pct(d.speedMultPct - 100)}` },
      { labelKey: 'DEF', text: `${d.def} (-${pct(d.damageReductionPct)} ${this.i18n.translate('de daño')})` },
      { labelKey: 'Daño recibido', text: `-${pct(d.damageReductionPct)}` },
      { labelKey: 'Crítico', text: pct(d.critChancePct) },
      { labelKey: 'Flee', text: pct(d.fleePct) },
      { labelKey: 'Área', text: `+${pct(d.areaMultPct - 100)}` },
      { labelKey: 'Armadura', text: `${d.armor}` },
      { labelKey: 'EXP', text: `+${pct(d.expMultPct - 100)}` },
      { labelKey: 'Zeny', text: `+${pct(d.zenyMultPct - 100)}` },
      { labelKey: 'Perforación', text: pct(d.piercePct) },
      { labelKey: 'Daño crítico', text: `×${Math.round(d.critMultPct) / 100}` },
      { labelKey: 'Doble casteo', text: pct(d.doubleChancePct) },
      { labelKey: 'Descubrimiento', text: `+${pct(d.discoveryPct)}` },
      { labelKey: 'Rapidez de casteo', text: `${Math.round(rawCast * 100)} (-${castCool}%)` },
    ];
    return rows;
  });

  readonly canReset = computed(() => {
    const char = this.character();
    return remainingStatPoints(char.level, initialStats()) !== remainingStatPoints(char.level, char.stats);
  });

  readonly primaryRows = computed(() => {
    const char = this.character();
    const totalPrimary = this.totals().primary;
    return PRIMARY_STATS.map((stat) => {
      const value = char.stats[stat];
      const equipBonus = Math.round(totalPrimary[stat] - value);
      return {
        stat,
        label: STAT_LABELS[stat],
        value,
        equipBonus,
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

  /** 原作 AG。以總素質決定刻度，再用相同刻度繪製基礎與總素質。 */
  valuePolygon(total = false): string {
    const totals = this.totals().primary;
    const stats = total ? totals : this.character().stats;
    const highest = Math.max(...Object.values(totals));
    const maxVal = Math.min(STAT_MAXIMUM, Math.max(20, Math.ceil(highest / 10) * 10));
    return PRIMARY_STATS.map((stat, idx) => {
      const ratio = Math.min(1, stats[stat] / maxVal);
      const angle = -Math.PI / 2 + (idx * Math.PI * 2) / 6;
      const x = 100 + Math.cos(angle) * 62 * ratio;
      const y = 92 + Math.sin(angle) * 62 * ratio;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
  }

  applyAdjustment(stat: PrimaryStat, delta: number): void {
    const character = this.character();
    if (delta > 0 ? !canRaiseStat(character.level, character.stats, stat) : character.stats[stat] <= STAT_MINIMUM) {
      return;
    }
    this.adjustStat.emit({ stat, delta });
  }

  onReset(): void {
    this.resetStats.emit();
  }

  onPlusContextMenu(event: MouseEvent, stat: PrimaryStat): void {
    event.preventDefault();
    this.applyAdjustment(stat, 10);
  }

  onMinusContextMenu(event: MouseEvent, stat: PrimaryStat): void {
    event.preventDefault();
    this.applyAdjustment(stat, -10);
  }
}
