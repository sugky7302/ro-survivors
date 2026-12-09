import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { PlayerPreferencesRepository } from '@entities/player-settings';
import { formatCompactNumber } from '@shared/lib/number-format';
import { TranslatePipe } from '@shared/lib/i18n';
import { RoWindowComponent } from '@shared/ui';
import {
  computeDpsBarStyle,
  formatDamageSince,
  formatDpsPercent,
  type DpsBarStyle,
} from '../model/dps-meter.rules';
import type { DpsEntryView, DpsView } from '../model/dps-meter.view';

interface DpsRowModel {
  readonly id: string;
  readonly rank: number;
  readonly entry: DpsEntryView;
  readonly fillPct: number;
  readonly bar: DpsBarStyle;
  readonly percentText: string;
  readonly detailPercentText: string;
  readonly compactDamage: string;
  readonly compactDps: string | null;
  readonly sinceText: string | null;
}

/** 即時 DPS 面板：對齊原作 `gR` / `fC` / `SR`，顯示各來源傷害、DPS、相對百分比與懸停最高單擊詳情。 */
@Component({
  selector: 'dps-meter',
  imports: [TranslatePipe, RoWindowComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ro-window [windowTitle]="'battle.damage.title' | translate" [padded]="false">
      <div class="dps" data-testid="dps-meter">
        @if (rows().length === 0) {
          <div class="dps-empty" data-testid="dps-empty">{{ 'battle.damage.empty' | translate }}</div>
        } @else {
          <div class="dps-list" (mouseleave)="hoveredKey.set(null)">
            @for (row of rows(); track row.id) {
              <div
                class="dps-row"
                [class.dark]="row.bar.dark"
                [class.full]="row.bar.full"
                [attr.data-key]="row.id"
                tabindex="0"
                (mouseenter)="hoveredKey.set(row.id)"
                (focus)="hoveredKey.set(row.id)"
                (blur)="clearHover(row.id)"
              >
                <div
                  class="dps-fill"
                  [style.width.%]="row.fillPct"
                  [style.background]="row.bar.background"
                ></div>
                <span class="dps-name">
                  {{ row.rank }}. {{ row.entry.skillKey | translate }}@if (row.entry.part) { · {{ row.entry.part | translate }}}
                </span>
                <span class="dps-val">
                  @if (row.compactDps !== null) {
                    {{ row.compactDamage }} ({{ row.compactDps }}, {{ row.percentText }})
                  } @else {
                    {{ row.compactDamage }} ({{ row.percentText }})
                  }
                </span>
              </div>
            }
          </div>
          <div class="dps-total" data-testid="dps-total">
            <span>{{ 'battle.damage.total' | translate }}</span>
            @if (totalDpsText(); as totalDps) {
              <b>{{ compactTotal() }} · {{ totalDps }} {{ 'battle.damage.dps' | translate }}</b>
            } @else {
              <b>{{ view().totalDamage }}</b>
            }
          </div>
          @if (activeDetail(); as detail) {
            <div class="dps-detail" data-testid="dps-detail" role="tooltip">
              <div class="dps-detail-head">
                <b>
                  {{ detail.entry.skillKey | translate }}@if (detail.entry.part) { · {{ detail.entry.part | translate }}}
                </b>
              </div>
              <div class="dps-detail-rows">
                <span>{{ 'battle.damage.totalDamage' | translate }}</span>
                <b>{{ formatWhole(detail.entry.damage) }}</b>
                @if (detail.entry.dps !== undefined) {
                  <span>{{ 'battle.damage.dps' | translate }}</span>
                  <b>{{ formatWhole(detail.entry.dps) }}</b>
                }
                @if (detail.entry.maxHit && detail.entry.maxHit > 0) {
                  <span>{{ 'battle.damage.highestHit' | translate }}</span>
                  <b data-testid="dps-max-hit">{{ formatWhole(detail.entry.maxHit) }}</b>
                }
                <span>{{ 'battle.damage.ofDamage' | translate }}</span>
                <b>{{ detail.detailPercentText }}</b>
                @if (detail.sinceText !== null) {
                  <span>{{ 'battle.damage.dealingDamageSince' | translate }}</span>
                  <b>{{ 'battle.damage.min' | translate }} {{ detail.sinceText }}</b>
                }
              </div>
            </div>
          }
        }
      </div>
    </ro-window>
  `,
  styles: [
    `
      .dps { display: flex; flex-direction: column; gap: 4px; padding: 8px; color: var(--ro-text); font-size: var(--fs-md); }
      .dps-empty { opacity: 0.75; font-size: 11px; }
      .dps-list { display: flex; flex-direction: column; gap: 3px; max-block-size: min(110px, 22vh); overflow-y: auto; }
      .dps-row { position: relative; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 2px 6px; border-radius: 3px; overflow: hidden; flex: none; background: var(--ro-panel-2); color: var(--ro-text); cursor: default; }
      .dps-row.dark .dps-name { color: #fff; text-shadow: 0 1px 1px rgb(0 0 0 / 55%); }
      .dps-row.full .dps-val { color: #fff; text-shadow: 0 1px 1px rgb(0 0 0 / 55%); }
      .dps-fill { position: absolute; inset: 0 auto 0 0; pointer-events: none; }
      .dps-name, .dps-val { position: relative; z-index: 1; white-space: nowrap; }
      .dps-name { overflow: hidden; text-overflow: ellipsis; }
      .dps-val { font-variant-numeric: tabular-nums; font-weight: 600; }
      .dps-total { display: flex; justify-content: space-between; gap: 8px; font-weight: 700; margin-top: 2px; border-top: 1px solid var(--ro-line); padding-top: 3px; }
      .dps-detail { margin-top: 4px; padding: 6px 8px; border-radius: 4px; background: var(--ro-panel-2); border: 1px solid var(--ro-line); }
      .dps-detail-head { margin-bottom: 4px; }
      .dps-detail-rows { display: grid; grid-template-columns: 1fr auto; gap: 2px 10px; font-variant-numeric: tabular-nums; }
    `,
  ],
})
export class DpsMeterComponent {
  private readonly preferences = inject(PlayerPreferencesRepository);
  readonly view = input.required<DpsView>();
  protected readonly hoveredKey = signal<string | null>(null);

  protected readonly rows = computed<readonly DpsRowModel[]>(() => {
    const entries = this.view().entries;
    const topDamage = entries.reduce((max, entry) => Math.max(max, entry.damage), 0);
    return entries.map((entry, index) => {
      const id = entry.key ?? `${entry.skillKey}#${index}`;
      const fillPct = topDamage > 0 ? (entry.damage / topDamage) * 100 : 0;
      return {
        id,
        rank: index + 1,
        entry,
        fillPct,
        bar: computeDpsBarStyle(entry.ratio, fillPct),
        percentText: formatDpsPercent(entry.ratio, false),
        detailPercentText: formatDpsPercent(entry.ratio, true),
        compactDamage: this.formatWhole(entry.damage),
        compactDps: entry.dps !== undefined ? this.formatWhole(entry.dps) : null,
        sinceText: entry.sinceSec !== undefined ? formatDamageSince(entry.sinceSec) : null,
      };
    });
  });

  protected readonly compactTotal = computed(() => this.formatWhole(this.view().totalDamage));

  protected readonly totalDpsText = computed(() => {
    const totalDps = this.view().totalDps;
    return totalDps !== undefined ? this.formatWhole(totalDps) : null;
  });

  protected readonly activeDetail = computed(() => {
    const key = this.hoveredKey();
    if (!key) return null;
    return this.rows().find((row) => row.id === key) ?? null;
  });

  protected clearHover(id: string): void {
    if (this.hoveredKey() === id) this.hoveredKey.set(null);
  }

  /** 顯示目前偏好指定的整數格式。 */
  protected formatWhole(value: number): string {
    return formatCompactNumber(value, this.preferences.preferences().numberDisplay);
  }
}
