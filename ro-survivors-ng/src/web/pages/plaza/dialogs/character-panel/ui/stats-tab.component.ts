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
  signal,
} from '@angular/core';
import type { AccountStash } from '@game/inventory';
import {
  PRIMARY_STATS, STAT_MINIMUM, STAT_MAXIMUM, canRaiseStat, activeTiming, hasteFactor,
  CAST_EXAMPLE_SECONDS, initialStats, remainingStatPoints, statUpgradeCost, type Character,
  type PrimaryStat,
} from '@game/characters';
import { PlayerPreferencesRepository } from '@web/adapters/player-settings';
import { formatCompactNumber } from '@web/shared/number-format';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';
import { RoButtonDirective } from '@web/ui/controls';
import { weaponTiming } from '@game';
import { previewExpedition, computeCharacterStats } from '@game/equipment';

/** 顯示實戰衍生值，配點後可標出變化方向。 */
interface DerivedRowVm {
  readonly labelKey: string;
  readonly text: string;
  readonly change?: 'up' | 'down';
}

/** 以當前角色與配裝顯示基礎素質及衍生能力值。 */
@Component({
  selector: 'ro-stats-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoButtonDirective, TranslatePipe],
  template: `
    <div class="cp-tab-scroll">
      <div class="status-layout">
        <section class="status-box">
          <div class="box-title">{{ 'character.stats.stats' | translate }}</div>

          <div class="primary-layout">
            <div class="radar" id="cp-radar">
              <svg viewBox="0 0 200 190" aria-hidden="true">
                <polygon [attr.points]="gridPolygon(1)" class="radar-grid" />
                <polygon [attr.points]="gridPolygon(2 / 3)" class="radar-grid" />
                <polygon [attr.points]="gridPolygon(1 / 3)" class="radar-grid" />
                <polygon [attr.points]="valuePolygon(true)" class="radar-total" />
                <polygon [attr.points]="valuePolygon()" class="radar-fill" />
                @for (axis of radarLabels(); track axis.stat) {
                  <text [attr.x]="axis.x" [attr.y]="axis.y" [attr.data-stat]="axis.stat" class="radar-label" text-anchor="middle">
                    {{ axis.label }}
                    <tspan [attr.x]="axis.x" dy="1em" class="radar-value">
                      {{ axis.value }}@if (axis.equipBonus > 0) {
                        <tspan class="radar-bonus">{{ '\u00a0+' + axis.equipBonus }}</tspan>
                      }
                    </tspan>
                  </text>
                }
              </svg>
              <span class="radar-scale">{{ 'character.stats.scale' | translate }} 0–{{ radarScale() }}</span>
            </div>

            <div class="primary-controls">
              <div class="prim-list" id="cp-prim">
                @for (row of primaryRows(); track row.stat) {
                  <div class="prim-row" [attr.data-stat]="row.stat">
                    <span class="prim-name">{{ row.label }}</span>
                    <b class="prim-val">{{ row.value }}@if (row.equipBonus > 0) {
                      <i class="prim-bonus">{{ ' +' + row.equipBonus }}</i>
                    }</b>
                    <button
                      type="button"
                      roButton
                      size="small"
                      [attr.aria-label]="'− ' + row.label"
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
                      [attr.aria-label]="'+ ' + row.label"
                      [disabled]="!row.canIncrease"
                      (click)="applyAdjustment(row.stat, 1)"
                      (contextmenu)="onPlusContextMenu($event, row.stat)"
                    >
                      +
                    </button>
                    <!-- 原作：只要還沒到 STAT_MAXIMUM（99）就顯示下一點的花費；
                         「máx.」只在數值到 99 時出現（剩餘點數不足不是上限）。 -->
                    <span class="prim-cost">
                      @if (row.value < statMax) {
                        {{ 'character.stats.cost' | translate }}
                        <span [class.ro-shortage]="row.cost > pointsLeft()">{{ row.cost }}</span>
                      } @else {
                        {{ 'character.stats.max' | translate }}
                      }
                    </span>
                  </div>
                }
              </div>

              <details (toggle)="previewOpen.set(preview.open)" #preview>
                <summary>{{ 'character.stats.previewPoint' | translate }}</summary>
                @if (previewOpen()) {
                  <select #stat [value]="selectedStat()" (change)="choosePreview(stat.value)">
                    @for (row of primaryRows(); track row.stat) {
                      <option [value]="row.stat">{{ row.label }} +1</option>
                    }
                  </select>
                  <div aria-live="polite">
                    @if (nextPoint(); as point) {
                      {{ point.label | translate }} {{ point.before }} → {{ point.after }}
                      @for (extra of point.extras; track extra.key) {
                        <div>{{ extra.key | translate }} {{ extra.before }} → {{ extra.after }}</div>
                      }
                    } @else {
                      {{ 'character.stats.max' | translate }}
                    }
                  </div>
                }
              </details>
              <div class="status-left">
                <span>{{ 'character.stats.pointsLeft' | translate }}</span>
                <b>{{ pointsLeft() }}</b>
              </div>
            </div>
          </div>
        </section>

        <section class="status-box">
          <div class="box-title">{{ 'character.stats.inARun' | translate }}</div>
          <dl class="stat-grid" id="cp-derived">
            @for (row of derivedList(); track row.labelKey) {
              <div class="derived-item" [class.hit]="!!row.change" [class.up]="row.change === 'up'" [class.down]="row.change === 'down'">
                <dt>{{ row.labelKey | translate }}</dt>
                <dd>@if (row.change === 'up') {▲ }@else if (row.change === 'down') {▼ }{{ row.text }}</dd>
              </div>
            }
          </dl>
        </section>
      </div>

      <div class="stat-strip" id="cp-stats">
        @for (row of summaryStrip(); track row.labelKey) {
          <div class="stat-chip"><span>{{ row.labelKey | translate }}</span><b>{{ row.text }}</b></div>
        }
      </div>
    </div>

    <div class="btn-row cp-reset-row">
      <span class="muted">
        {{ 'character.stats.allocationHint' | translate }}
      </span>
      <div class="cp-reset-actions">
        <button
          id="cp-stat-reset"
          type="button"
          roButton
          size="small"
          (click)="onReset()"
        >
          {{ 'character.stats.resetStats' | translate }}
        </button>
      </div>
    </div>
  `,
  styles: `
    .status-layout {
      display: grid;
      grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
      gap: 10px;
    }

    .status-box,
    .stat-strip {
      padding: 10px 12px;
      border-radius: 12px;
      background: var(--ro-surface);
      border: 1px solid var(--ro-line);
    }

    .box-title {
      margin-bottom: 6px;
      font-weight: 900;
      color: var(--ro-blue-3);
      font-size: var(--fs-sm);
    }

    .primary-layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      align-items: center;
    }

    .radar {
      display: grid;
      justify-items: center;
      min-width: 0;
      padding-inline-end: 14px;
      border-inline-end: 1px solid var(--ro-line);
    }

    .radar svg {
      display: block;
      width: min(100%, 258px);
      height: auto;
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

    .radar-fill {
      fill: rgba(58, 91, 180, 0.25);
      stroke: var(--ro-blue-2);
      stroke-width: 2;
    }

    .radar-label {
      font-size: 10px;
      font-weight: 900;
      fill: var(--ro-blue-3);
    }

    .radar-value {
      fill: var(--ro-text);
    }

    .radar-bonus {
      fill: var(--ro-blue-2);
    }

    .radar-scale {
      justify-self: end;
      color: var(--ro-muted);
      font-size: var(--fs-xs);
      font-weight: 700;
    }

    .primary-controls {
      padding-inline-start: 14px;
    }

    .prim-row {
      display: grid;
      grid-template-columns: minmax(2.5em, 1fr) max-content 30px 30px 5em;
      align-items: center;
      gap: 4px;
      min-height: 36px;
    }

    .prim-row + .prim-row {
      border-top: 1px solid var(--ro-panel-2);
    }

    .prim-row button {
      width: 30px;
      height: 28px;
      margin: 0;
      padding: 0;
    }

    .prim-name {
      font-weight: 900;
      color: var(--ro-blue-3);
      font-size: var(--fs-sm);
    }

    .prim-val,
    .prim-cost {
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }

    .prim-val {
      text-align: right;
      font-size: var(--fs-sm);
      color: var(--ro-text);
    }

    .prim-bonus {
      font-style: normal;
      color: var(--ro-blue-2);
    }

    .prim-cost {
      font-size: var(--fs-xs);
      color: var(--ro-muted);
    }

    .status-left {
      display: flex;
      align-items: baseline;
      gap: 6px;
      margin-top: 8px;
      font-size: var(--fs-sm);
      font-weight: 800;
    }

    .status-left b {
      color: var(--ro-blue-2);
    }

    .stat-grid {
      display: grid;
      gap: 4px;
      margin: 0;
    }

    .derived-item,
    .stat-chip {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: baseline;
      gap: 6px;
      font-size: var(--fs-sm);
    }

    .derived-item dt,
    .stat-chip span {
      color: var(--ro-muted);
      font-weight: 700;
    }

    .derived-item dd,
    .stat-chip b {
      margin: 0;
      text-align: end;
      color: var(--ro-text);
      font-weight: 800;
      font-variant-numeric: tabular-nums;
    }

    .derived-item.hit.up dt,
    .derived-item.hit.up dd {
      color: var(--ro-green, #1b8c62);
    }

    .derived-item.hit.down dt,
    .derived-item.hit.down dd {
      color: var(--ro-red, #c4232c);
    }

    .stat-strip {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 6px;
      margin-top: 10px;
      padding: 8px;
    }

    .stat-chip {
      padding: 4px 8px;
      border-radius: 8px;
      background: var(--ro-panel-2);
    }

    .muted {
      font-size: var(--fs-xs);
      color: var(--ro-muted);
    }

    @media (max-width: 960px) {
      .status-layout {
        grid-template-columns: minmax(0, 1fr);
      }
    }

    @media (max-width: 640px) {
      .primary-layout {
        grid-template-columns: minmax(0, 1fr);
      }

      .radar {
        padding-inline-end: 0;
        border-inline-end: 0;
      }

      .primary-controls {
        padding-inline-start: 0;
      }

      .stat-chip {
        grid-template-columns: minmax(0, 1fr);
        gap: 2px;
        overflow-wrap: anywhere;
      }
    }
  `,
})
export class StatsTabComponent {
  private readonly preferences = inject(PlayerPreferencesRepository);
  private readonly i18n = inject(TranslateService);

  /** 屬性上限（原作 `ul` = 99）：只有達到它才顯示「máx.」。 */
  protected readonly statMax = STAT_MAXIMUM;

  readonly character = input.required<Character>();
  readonly stash = input.required<AccountStash>();

  readonly adjustStat = output<{ readonly stat: PrimaryStat; readonly delta: number }>();
  readonly resetStats = output<void>();

  readonly pointsLeft = computed(() =>
    remainingStatPoints(this.character().level, this.character().stats),
  );

  private readonly totals = computed(() => computeCharacterStats(this.character(), this.stash()));
  readonly derived = computed(() => this.totals().derived);

  readonly previewOpen = signal(false);
  readonly selectedStat = signal<PrimaryStat>('str');

  /** 只接受角色的六項素質。預覽不消耗點數，也不寫入存檔。 */
  choosePreview(value: string): void {
    const stat = PRIMARY_STATS.find(key => key === value);
    if (stat) this.selectedStat.set(stat);
  }

  /** 只在展開時試算指定的一點，沿用出征裝備和普攻溢出規則。 */
  readonly nextPoint = computed(() => {
    const stat = this.selectedStat();
    const hero = this.character();
    if (hero.stats[stat] >= STAT_MAXIMUM) return null;
    const next = { ...hero, stats: { ...hero.stats, [stat]: hero.stats[stat] + 1 } };
    const before = previewExpedition(hero, this.stash()).stats;
    const after = previewExpedition(next, this.stash()).stats;
    const label = {
      str: 'attribute.derived.meleeAtk', dex: 'attribute.derived.rangedAtk', int: 'attribute.derived.matk',
      vit: 'attribute.derived.hp', agi: 'skill.timing.attack', luk: 'attribute.derived.zeny',
    }[stat];
    /** 保留小數差異，攻速到頂後仍顯示普攻增傷。 */
    const value = (stats: typeof before) => {
      if (stat === 'agi') {
        const attack = weaponTiming({ agi: stats.agi, flat: stats.flatAspd, percent: stats.attackRate });
        return attack.intervalMs.toFixed(2) + ' ms (+' + (attack.bonus * 100).toFixed(2) + '%)';
      }
      if (stat === 'luk') return '+' + (stats.luckGoldBonus * 100).toFixed(2) + '%';
      const field = { str: 'atk', dex: 'atkRanged', int: 'matk', vit: 'maxHp' } as const;
      return String(Number(stats[field[stat]].toFixed(2)));
    };
    const extras = [
      ['character.buildChange.discovery', before.luckDiscoveryBonus * 100, after.luckDiscoveryBonus * 100],
      ['character.buildChange.crit', before.critChance * 100, after.critChance * 100],
      ['character.buildChange.flee', before.flee * 100, after.flee * 100],
      ['character.buildChange.perfect', before.perfectFlee, after.perfectFlee],
      ['character.buildChange.def', before.def, after.def],
      ['character.buildChange.mdef', before.mdef, after.mdef],
      ['character.buildChange.cast', Math.max(0, 100 - before.dex - before.int / 2),
        Math.max(0, 100 - after.dex - after.int / 2)],
    ] as const;
    return { label, before: value(before), after: value(after),
      extras: extras.filter(([, a, b]) => a !== b).map(([key, a, b]) => ({
        key, before: Number(a.toFixed(2)), after: Number(b.toFixed(2)),
      })) };
  });

  private readonly lastDelta = signal<-1 | 0 | 1>(0);
  private readonly prevDerived = signal<ReadonlyMap<string, string>>(new Map());

  private readonly rawDerivedList = computed<readonly DerivedRowVm[]>(() => {
    const d = this.derived();
    const display = this.preferences.preferences().numberDisplay;
    const rawHaste = d.haste;
    const hasteText = Math.round(rawHaste * 100);
    const coolPct = Math.round((1 - hasteFactor(rawHaste)) * 100);
    const { dex, int } = this.totals().primary;
    /** 角色面板的兩種詠唱範例共用正式減免公式。 */
    const example = (mode: 'single' | 'area') => activeTiming({
      castMs: CAST_EXAMPLE_SECONDS[mode] * 1000, actionMs: 300, cooldownMs: 0,
    }, mode, { dex, int, castReduction: d.castHaste }).castMs / 1000;
    const singleCast = example('single');
    const areaCast = example('area');
    const fmtSec = (v: number): string => (v > 0 ? `${Math.round(v * 100) / 100} s` : this.i18n.translate('character.stats.instant'));
    return [
      { labelKey: 'attribute.derived.maxHp', text: formatCompactNumber(d.maxHp, display) },
      { labelKey: 'attribute.derived.regen', text: `${formatCompactNumber(d.regen, display)} HP/s` },
      { labelKey: 'attribute.derived.meleeAtk', text: `${formatCompactNumber(d.atk, display)} (${Math.round(d.powerMelee * 100)}%)` },
      { labelKey: 'attribute.derived.rangedAtk', text: `${formatCompactNumber(d.atkRanged, display)} (${Math.round(d.powerRanged * 100)}%)` },
      { labelKey: 'attribute.derived.matk', text: `${formatCompactNumber(d.matk, display)} (${Math.round(d.powerMagic * 100)}%)` },
      { labelKey: 'attribute.derived.haste', text: `${hasteText} (-${coolPct}% ${this.i18n.translate('character.stats.cooldownSuffix')})` },
      { labelKey: 'attribute.derived.critChance', text: `${Math.round(d.critChancePct)}%` },
      { labelKey: 'attribute.derived.castSingleMax', text: fmtSec(singleCast) },
      { labelKey: 'attribute.derived.castAreaMax', text: fmtSec(areaCast) },
    ];
  });

  /** 對齊原作 main-B5fPZH1M.js `zh(I)`：素質增減後於受影響的衍生屬性標示 `▲` / `▼`。 */
  readonly derivedList = computed<readonly DerivedRowVm[]>(() => {
    const rows = this.rawDerivedList();
    const dir = this.lastDelta();
    const prev = this.prevDerived();
    if (dir === 0 || prev.size === 0) return rows;
    const change: 'up' | 'down' = dir > 0 ? 'up' : 'down';
    return rows.map((row) =>
      prev.has(row.labelKey) && prev.get(row.labelKey) !== row.text ? { ...row, change } : row,
    );
  });

  readonly summaryStrip = computed<readonly DerivedRowVm[]>(() => {
    const d = this.derived();
    const display = this.preferences.preferences().numberDisplay;
    const pct = (v: number): string => `${Math.round(v)}%`;
    const rawHaste = d.haste;
    const coolInt = Math.round((1 - hasteFactor(rawHaste)) * 100);
    const rawCast = d.castHaste;
    const castCool = Math.round((1 - hasteFactor(rawCast)) * 100);
    const rows: DerivedRowVm[] = [
      { labelKey: 'attribute.derived.hp', text: formatCompactNumber(d.maxHp, display) },
      { labelKey: 'attribute.derived.damage', text: `+${pct(d.damageMultPct - 100)}` },
      { labelKey: 'attribute.derived.haste', text: `${Math.round(rawHaste * 100)} (-${coolInt}% ${this.i18n.translate('character.stats.cooldownSuffix')})` },
      { labelKey: 'attribute.derived.speed', text: `+${pct(d.speedMultPct - 100)}` },
      { labelKey: 'attribute.derived.def', text: `${formatCompactNumber(d.def, display)} (−${d.damageReductionPct}%)` },
      { labelKey: 'attribute.derived.mdef', text: `${formatCompactNumber(d.mdef, display)} (−${d.magicReductionPct}%)` },
      { labelKey: 'attribute.derived.generalReduction', text: `${d.generalReductionPct}%` },
      { labelKey: 'attribute.derived.critChance', text: pct(d.critChancePct) },
      { labelKey: 'attribute.derived.flee', text: pct(d.fleePct) },
      { labelKey: 'attribute.derived.area', text: `+${pct(d.areaMultPct - 100)}` },
      { labelKey: 'attribute.derived.armor', text: formatCompactNumber(d.armor, display) },
      { labelKey: 'attribute.derived.exp', text: `+${pct(d.expMultPct - 100)}` },
      { labelKey: 'attribute.derived.zeny', text: `+${pct(d.zenyMultPct - 100)}` },
      { labelKey: 'attribute.derived.pierce', text: pct(d.piercePct) },
      { labelKey: 'attribute.derived.critDamage', text: `${pct(d.critMultPct)}` },
      { labelKey: 'attribute.derived.doubleCast', text: pct(d.doubleChancePct) },
      { labelKey: 'attribute.derived.discovery', text: `+${pct(d.discoveryPct)}` },
      { labelKey: 'attribute.derived.castSpeed', text: `${Math.round(rawCast * 100)} (-${castCool}%)` },
    ];
    return rows;
  });

  private readonly canReset = computed(() => {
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
        label: this.i18n.t(`attribute.stat.${stat}`),
        value,
        equipBonus,
        cost: statUpgradeCost(value),
        canIncrease: canRaiseStat(char.level, char.stats, stat),
        canDecrease: value > STAT_MINIMUM,
      };
    });
  });

  readonly radarScale = computed(() => {
    const highest = Math.max(...Object.values(this.totals().primary));
    return Math.min(STAT_MAXIMUM, Math.max(20, Math.ceil(highest / 10) * 10));
  });

  readonly radarLabels = computed(() =>
    this.primaryRows().map((row, idx) => {
      const angle = -Math.PI / 2 + (idx * Math.PI * 2) / 6;
      return {
        ...row,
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
    const maxVal = this.radarScale();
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
    this.prevDerived.set(new Map(this.rawDerivedList().map((row) => [row.labelKey, row.text])));
    this.lastDelta.set(delta > 0 ? 1 : -1);
    this.adjustStat.emit({ stat, delta });
  }

  onReset(): void {
    if (this.canReset()) {
      this.prevDerived.set(new Map());
      this.lastDelta.set(0);
      this.resetStats.emit();
    }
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
