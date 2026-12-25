/**
 * 角色面板 — 素質狀態分頁（#cp-tab-stats）。
 * 包含六角 SVG 屬性雷達圖、六項素質逐點配置（右鍵或觸控長按一次 10 點）、剩餘點數、分組能力值與一鍵重置。
 */

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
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
import { RoButtonDirective, RoQualityTooltipDirective } from '@web/ui/controls';
import { statTooltip } from './stat-tooltip';
import { computeCharacterStats, previewStatEffects } from '@game/equipment';

/** 顯示實戰衍生值，配點後可標出變化方向。 */
interface DerivedRowVm {
  readonly labelKey: string;
  readonly text: string;
  readonly change?: 'up' | 'down';
}

/** 依用途歸類的能力值，供右欄分組顯示。 */
interface DerivedGroupVm {
  readonly titleKey: string;
  readonly rows: readonly DerivedRowVm[];
}

/** 觸控按住多久視為長按（毫秒）。 */
const LONG_PRESS_MS = 500;

/** 以當前角色與配裝顯示基礎素質及衍生能力值。 */
@Component({
  selector: 'ro-stats-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoButtonDirective, RoQualityTooltipDirective, TranslatePipe],
  template: `
    <div class="status-layout">
      <section class="status-main" data-ro-tooltip-region>
        <header class="status-head">
          <h2>{{ 'character.stats.stats' | translate }}</h2>
          <span class="status-left">{{ 'character.stats.pointsLeft' | translate }} <b>{{ pointsLeft() }}</b></span>
          <div class="radar-legend">
            <span class="legend-base">{{ 'character.stats.base' | translate }}</span>
            <span class="legend-total">{{ 'character.stats.withEquipment' | translate }}</span>
            <span class="radar-scale">{{ 'character.stats.scale' | translate }} 0–{{ radarScale() }}</span>
          </div>
        </header>

        <div class="radar" id="cp-radar">
          <svg viewBox="0 0 200 190" aria-hidden="true">
            <polygon [attr.points]="gridPolygon(1)" class="radar-grid radar-edge" />
            @for (scale of gridScales; track scale) {
              <polygon [attr.points]="gridPolygon(scale)" class="radar-grid" />
            }
            <path [attr.d]="axisPath" class="radar-grid" />
            <polygon [attr.points]="valuePolygon(true)" class="radar-total" />
            <polygon [attr.points]="valuePolygon()" class="radar-fill" />
            @for (axis of radarLabels(); track axis.stat) {
              <text [attr.x]="axis.x" [attr.y]="axis.y" [attr.data-stat]="axis.stat" class="radar-label" text-anchor="middle"
                [roQualityTooltip]="axis.tooltip">{{ axis.label }}</text>
            }
          </svg>
        </div>

        <div class="prim-list" id="cp-prim" data-ro-tooltip-avoid="buttons">
          @for (row of primaryRows(); track row.stat) {
            <div class="prim-row" [attr.data-stat]="row.stat">
              <span class="prim-name" tabindex="0" [roQualityTooltip]="row.tooltip">{{ row.label }}</span>
              <b class="prim-val">{{ row.value }}</b>
              <span class="prim-bonus">@if (row.equipBonus > 0) {+{{ row.equipBonus }}}</span>
              <button
                type="button"
                roButton
                size="small"
                [attr.aria-label]="'− ' + row.label"
                [disabled]="!row.canDecrease"
                (click)="onStepClick($event, row.stat, -1)"
                (contextmenu)="onStepContextMenu($event, row.stat, -1)"
                (pointerdown)="onStepPress($event, row.stat, -1)"
                (pointerup)="endStepPress()"
                (pointerleave)="endStepPress()"
                (pointercancel)="endStepPress()"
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
                (click)="onStepClick($event, row.stat, 1)"
                (contextmenu)="onStepContextMenu($event, row.stat, 1)"
                (pointerdown)="onStepPress($event, row.stat, 1)"
                (pointerup)="endStepPress()"
                (pointerleave)="endStepPress()"
                (pointercancel)="endStepPress()"
              >
                +
              </button>
              <!-- 原作：只要還沒到 STAT_MAXIMUM（99）就顯示下一點的花費；
                   「máx.」只在數值到 99 時出現（剩餘點數不足不是上限）。 -->
              <span class="prim-cost">
                @if (row.value < statMax) {
                  <span [class.ro-shortage]="row.cost > pointsLeft()">{{ 'character.stats.cost' | translate }} {{ row.cost }}</span>
                } @else {
                  {{ 'character.stats.max' | translate }}
                }
              </span>
            </div>
          }
        </div>

        <div class="status-foot">
          <span class="muted hint-mouse">{{ 'character.stats.allocationHint' | translate }}</span>
          <span class="muted hint-touch">{{ 'character.stats.allocationHintTouch' | translate }}</span>
          <button id="cp-stat-reset" type="button" roButton size="small" (click)="onReset()">
            {{ 'character.stats.resetStats' | translate }}
          </button>
        </div>
      </section>

      <section class="status-side">
        <header class="status-head"><h2>{{ 'character.stats.inARun' | translate }}</h2></header>
        <div class="stat-groups" id="cp-derived">
          @for (group of derivedGroups(); track group.titleKey) {
            <section class="stat-group">
              <h3>{{ group.titleKey | translate }}</h3>
              <dl>
                @for (row of group.rows; track row.labelKey) {
                  <div class="derived-item" [class.hit]="!!row.change" [class.up]="row.change === 'up'" [class.down]="row.change === 'down'">
                    <dt>{{ row.labelKey | translate }}</dt>
                    <dd>@if (row.change === 'up') {▲ }@else if (row.change === 'down') {▼ }{{ row.text }}</dd>
                  </div>
                }
              </dl>
            </section>
          }
        </div>
      </section>
    </div>
  `,
  styles: `
    :host { display: grid; min-height: 100%; }

    .status-layout {
      flex: 1 0 auto;
      display: grid;
      grid-template-columns: minmax(0, 1.44fr) minmax(0, 1fr);
      color: var(--ro-text);
      font-variant-numeric: tabular-nums;
    }

    .status-main, .status-side {
      display: flex;
      flex-direction: column;
      gap: 12px;
      min-width: 0;
      padding: 16px 20px;
    }

    .status-main { border-inline-end: 1px solid var(--ro-line); }

    .status-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 12px;
      min-height: 28px;
    }

    h2, h3, dl, dd { margin: 0; }
    h2 { font-size: var(--fs-xl); font-weight: 700; }

    .status-left {
      padding: 3px 10px;
      border-radius: 9px;
      background: var(--ro-selected);
      color: var(--ro-blue-3);
      font-size: 13px;
      font-weight: 600;
    }

    .radar-legend {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 12px;
      margin-inline-start: auto;
      color: var(--ro-muted);
      font-size: 13px;
    }

    .legend-base::before, .legend-total::before {
      content: '';
      display: inline-block;
      width: 10px;
      height: 10px;
      margin-inline-end: 6px;
      border-radius: 3px;
      background: var(--ro-blue-2);
    }

    .legend-total::before { opacity: 0.4; }

    .radar, .stat-group {
      border: 1px solid var(--ro-line);
      border-radius: 11px;
      background: var(--ro-panel);
    }

    /* 雷達圖只使用剩餘高度，避免把重置鈕推出視窗。 */
    .radar { position: relative; flex: 1 0 186px; }
    .radar svg { position: absolute; inset: 6px; width: calc(100% - 12px); height: calc(100% - 12px); }
    .radar-grid { fill: none; stroke: var(--ro-line); stroke-width: 0.8; }
    .radar-edge { fill: var(--ro-surface); stroke: var(--ro-btn-border); }

    .radar-total {
      fill: var(--ro-blue-2);
      fill-opacity: 0.2;
      stroke: var(--ro-blue-1);
      stroke-width: 1.2;
    }

    .radar-fill {
      fill: var(--ro-blue-2);
      fill-opacity: 0.34;
      stroke: var(--ro-blue-2);
      stroke-width: 1.6;
    }

    .radar-label, .prim-name {
      --ro-anchored-tooltip-zoom: var(--ui);
      cursor: help;
    }
    .radar-label { fill: var(--ro-text); font-size: 10px; font-weight: 700; }

    .prim-list {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
    }

    .prim-row {
      display: grid;
      grid-template-columns: 36px 26px 28px 34px 34px minmax(0, 1fr);
      align-items: center;
      gap: 6px;
      padding: 5px 12px;
      border: 1px solid var(--ro-line);
      border-radius: 10px;
      background: var(--ro-surface);
      font-size: var(--fs-lg);
    }

    .prim-row button {
      width: 34px;
      height: 34px;
      margin: 0;
      padding: 0;
      font-size: 16px;
      touch-action: manipulation;
      user-select: none;
      -webkit-touch-callout: none;
    }

    .prim-name {
      font-weight: 700;
      text-decoration: underline dotted;
      text-underline-offset: 3px;
    }
    .prim-name:focus-visible { outline: 2px solid var(--ro-blue-2); outline-offset: 2px; }
    .prim-val { text-align: end; }
    .prim-bonus { color: var(--ro-blue-2); font-size: 13px; font-weight: 600; }
    .prim-cost { color: var(--ro-muted); font-size: 13px; text-align: end; }

    .status-foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    .status-foot button { flex: none; min-height: 34px; margin: 0; }
    .muted { color: var(--ro-muted); font-size: 13px; }
    .hint-touch { display: none; }

    @media (pointer: coarse) {
      .hint-mouse { display: none; }
      .hint-touch { display: inline; }
    }

    .stat-groups {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }

    .stat-group { padding: 10px 11px; }
    h3 { margin-bottom: 5px; font-size: 15px; font-weight: 700; }

    .derived-item {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      column-gap: 6px;
      min-height: 24px;
      font-size: 13px;
    }

    dt { color: var(--ro-muted); }
    dd { margin-inline-start: auto; font-weight: 600; text-align: end; }
    .derived-item.up dd { color: var(--success); }
    .derived-item.down dd { color: var(--danger); }

    @media (max-width: 880px) {
      .status-layout { grid-template-columns: minmax(0, 1fr); }
      .status-main, .status-side { padding: 14px; }
      .status-main { border-inline-end: 0; border-bottom: 1px solid var(--ro-line); }
    }

    @media (max-width: 580px) {
      .prim-list, .stat-groups { grid-template-columns: minmax(0, 1fr); }
      /* 手機先顯示配點，加點時不必捲過雷達圖。 */
      .prim-list { order: 1; }
      .radar { order: 2; flex-basis: 250px; }
      .status-foot { order: 3; }
      .prim-row { grid-template-columns: 40px 28px minmax(0, 1fr) 44px 44px minmax(52px, auto); }
      .prim-row button { width: 44px; height: 44px; }
      .status-foot button { min-height: 44px; }
      .derived-item { min-height: 30px; font-size: var(--fs-lg); }
    }
  `,
})
export class StatsTabComponent {
  private readonly preferences = inject(PlayerPreferencesRepository);
  private readonly i18n = inject(TranslateService);

  /** 屬性上限（原作 `ul` = 99）：只有達到它才顯示「máx.」。 */
  protected readonly statMax = STAT_MAXIMUM;

  /** 雷達圖內圈相對於外框的比例。 */
  protected readonly gridScales = [0.8, 0.6, 0.4, 0.2] as const;

  /** 由中心連到各頂點的軸線。 */
  protected readonly axisPath = this.gridPolygon(1).split(' ').map((point) => `M100,92L${point}`).join('');

  readonly character = input.required<Character>();
  readonly stash = input.required<AccountStash>();

  readonly adjustStat = output<{ readonly stat: PrimaryStat; readonly delta: number }>();
  readonly resetStats = output<void>();

  readonly pointsLeft = computed(() =>
    remainingStatPoints(this.character().level, this.character().stats),
  );

  private readonly totals = computed(() => computeCharacterStats(this.character(), this.stash()));
  readonly derived = computed(() => this.totals().derived);

  private pressTimer: ReturnType<typeof setTimeout> | undefined;
  private touchPress = false;
  private longPressed = false;

  /** 分頁關閉時取消未完成的長按，避免對已移除的畫面配點。 */
  constructor() {
    inject(DestroyRef).onDestroy(() => this.endStepPress());
  }

  private readonly lastDelta = signal<-1 | 0 | 1>(0);
  private readonly prevDerived = signal<ReadonlyMap<string, string>>(new Map());

  /** 每項能力值只出現一次；變化方向由 derivedGroups 加上。 */
  private readonly rawGroups = computed<readonly DerivedGroupVm[]>(() => {
    const d = this.derived();
    const display = this.preferences.preferences().numberDisplay;
    const { dex, int } = this.totals().primary;
    const num = (value: number): string => formatCompactNumber(value, display);
    const pct = (value: number): string => `${Math.round(value)}%`;
    const reduction = (haste: number): number => Math.round((1 - hasteFactor(haste)) * 100);
    /** 角色面板的兩種詠唱範例共用正式減免公式。 */
    const example = (mode: 'single' | 'area'): string => {
      const seconds = activeTiming({
        castMs: CAST_EXAMPLE_SECONDS[mode] * 1000, actionMs: 300, cooldownMs: 0,
      }, mode, { dex, int, castReduction: d.castHaste }).castMs / 1000;
      return seconds > 0 ? `${Math.round(seconds * 100) / 100} s` : this.i18n.translate('character.stats.instant');
    };
    return [
      { titleKey: 'character.stats.groupAttack', rows: [
        { labelKey: 'attribute.derived.meleeAtk', text: `${num(d.atk)} (${pct(d.powerMelee * 100)})` },
        { labelKey: 'attribute.derived.rangedAtk', text: `${num(d.atkRanged)} (${pct(d.powerRanged * 100)})` },
        { labelKey: 'attribute.derived.matk', text: `${num(d.matk)} (${pct(d.powerMagic * 100)})` },
        { labelKey: 'attribute.derived.damage', text: `+${pct(d.damageMultPct - 100)}` },
        { labelKey: 'attribute.derived.critChance', text: pct(d.critChancePct) },
        { labelKey: 'attribute.derived.critDamage', text: pct(d.critMultPct) },
        { labelKey: 'attribute.derived.pierce', text: pct(d.piercePct) },
        { labelKey: 'attribute.derived.doubleCast', text: pct(d.doubleChancePct) },
      ] },
      { titleKey: 'character.stats.groupSurvival', rows: [
        { labelKey: 'attribute.derived.maxHp', text: num(d.maxHp) },
        { labelKey: 'attribute.derived.regen', text: `${num(d.regen)} HP/s` },
        { labelKey: 'attribute.derived.def', text: `${num(d.def)} (−${d.damageReductionPct}%)` },
        { labelKey: 'attribute.derived.mdef', text: `${num(d.mdef)} (−${d.magicReductionPct}%)` },
        { labelKey: 'attribute.derived.generalReduction', text: `${d.generalReductionPct}%` },
        { labelKey: 'attribute.derived.armor', text: num(d.armor) },
        { labelKey: 'attribute.derived.flee', text: pct(d.fleePct) },
      ] },
      { titleKey: 'character.stats.groupTempo', rows: [
        { labelKey: 'attribute.derived.haste', text: `${Math.round(d.haste * 100)} (-${reduction(d.haste)}% ${this.i18n.translate('character.stats.cooldownSuffix')})` },
        { labelKey: 'attribute.derived.castSpeed', text: `${Math.round(d.castHaste * 100)} (-${reduction(d.castHaste)}%)` },
        { labelKey: 'attribute.derived.castSingleMax', text: example('single') },
        { labelKey: 'attribute.derived.castAreaMax', text: example('area') },
        { labelKey: 'attribute.derived.speed', text: `+${pct(d.speedMultPct - 100)}` },
        { labelKey: 'attribute.derived.area', text: `+${pct(d.areaMultPct - 100)}` },
      ] },
      { titleKey: 'character.stats.groupReward', rows: [
        { labelKey: 'attribute.derived.exp', text: `+${pct(d.expMultPct - 100)}` },
        { labelKey: 'attribute.derived.zeny', text: `+${pct(d.zenyMultPct - 100)}` },
        { labelKey: 'attribute.derived.discovery', text: `+${pct(d.discoveryPct)}` },
      ] },
    ];
  });

  /** 對齊原作 main-B5fPZH1M.js `zh(I)`：素質增減後於受影響的衍生屬性標示 `▲` / `▼`。 */
  readonly derivedGroups = computed<readonly DerivedGroupVm[]>(() => {
    const groups = this.rawGroups();
    const dir = this.lastDelta();
    const prev = this.prevDerived();
    if (dir === 0 || prev.size === 0) return groups;
    const change: 'up' | 'down' = dir > 0 ? 'up' : 'down';
    return groups.map((group) => ({
      ...group,
      rows: group.rows.map((row) =>
        prev.has(row.labelKey) && prev.get(row.labelKey) !== row.text ? { ...row, change } : row,
      ),
    }));
  });

  private readonly canReset = computed(() => {
    const char = this.character();
    return remainingStatPoints(char.level, initialStats()) !== remainingStatPoints(char.level, char.stats);
  });

  readonly primaryRows = computed(() => {
    const char = this.character();
    const totalPrimary = this.totals().primary;
    const preview = previewStatEffects(char, this.stash());
    return PRIMARY_STATS.map((stat) => {
      const value = char.stats[stat];
      const equipBonus = Math.round(totalPrimary[stat] - value);
      return {
        stat,
        label: this.i18n.t(`attribute.stat.${stat}`),
        tooltip: statTooltip(stat, char, this.stash(), preview, this.i18n),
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

  /** 依比例產生六角格線的頂點座標。 */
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

  /** 送出配點請求並記住變更前的能力值；已達上下限或點數不足時不動作。 */
  applyAdjustment(stat: PrimaryStat, delta: number): void {
    const character = this.character();
    if (delta > 0 ? !canRaiseStat(character.level, character.stats, stat) : character.stats[stat] <= STAT_MINIMUM) {
      return;
    }
    this.prevDerived.set(new Map(this.rawGroups().flatMap((group) => group.rows.map((row) => [row.labelKey, row.text]))));
    this.lastDelta.set(delta > 0 ? 1 : -1);
    this.adjustStat.emit({ stat, delta });
  }

  /** 清除變化標記並要求重置；尚未配點時不動作。 */
  onReset(): void {
    if (this.canReset()) {
      this.prevDerived.set(new Map());
      this.lastDelta.set(0);
      this.resetStats.emit();
    }
  }

  /** 點擊調整 1 點；長按放開後瀏覽器補送的點擊不重複計算，鍵盤觸發不受影響。 */
  protected onStepClick(event: MouseEvent, stat: PrimaryStat, direction: 1 | -1): void {
    const followsLongPress = this.longPressed && event.detail !== 0;
    this.longPressed = false;
    if (!followsLongPress) this.applyAdjustment(stat, direction);
  }

  /** 觸控或觸控筆按住時開始計時，到時調整 10 點。滑鼠改用右鍵。 */
  protected onStepPress(event: PointerEvent, stat: PrimaryStat, direction: 1 | -1): void {
    this.endStepPress();
    this.longPressed = false;
    this.touchPress = event.pointerType !== 'mouse';
    if (this.touchPress) {
      this.pressTimer = setTimeout(() => this.triggerLongPress(stat, direction), LONG_PRESS_MS);
    }
  }

  /** 放開、移出或開始捲動時取消尚未觸發的長按。 */
  protected endStepPress(): void {
    clearTimeout(this.pressTimer);
    this.pressTimer = undefined;
  }

  /** 右鍵調整 10 點。部分行動瀏覽器長按也會送出此事件，須避免與計時器重複調整。 */
  protected onStepContextMenu(event: MouseEvent, stat: PrimaryStat, direction: 1 | -1): void {
    event.preventDefault();
    if (this.touchPress) {
      if (!this.longPressed) this.triggerLongPress(stat, direction);
    } else {
      this.applyAdjustment(stat, direction * 10);
    }
  }

  /** 執行一次長按配點，並標記後續點擊應忽略。 */
  private triggerLongPress(stat: PrimaryStat, direction: 1 | -1): void {
    this.endStepPress();
    this.longPressed = true;
    this.applyAdjustment(stat, direction * 10);
  }
}
