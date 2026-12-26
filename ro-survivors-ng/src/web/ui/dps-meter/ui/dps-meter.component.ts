import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { PlayerPreferencesRepository } from '@web/adapters/player-settings';
import { formatCompactNumber } from '@web/shared/number-format';
import { translateDamagePart, TranslatePipe, TranslateService } from '@web/adapters/locale';
import { RoButtonDirective, RoWindowComponent } from '@web/ui/controls';
import { formatDamageSince, formatDpsPercent } from '../model/dps-meter.rules';
import type { DpsEntryView, DpsView } from '../model/dps-meter.view';

/** 保留穩定的來源識別與列表、詳情所共用的格式化數值。 */
interface DpsRowModel {
  readonly id: string;
  readonly entry: DpsEntryView;
  readonly partText: string;
  readonly percentText: string;
  readonly compactDamage: string;
  readonly compactDps: string | null;
}

/** 列出整場傷害的各個來源。滑鼠、焦點與點按皆可讀取詳情。 */
@Component({
  selector: 'dps-meter',
  imports: [TranslatePipe, RoButtonDirective, RoWindowComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ro-window [windowTitle]="embedded() ? '' : ('battle.damage.title' | translate)" [padded]="false" [class.embedded]="embedded()">
      <div class="dps" data-testid="dps-meter">
        @if (rows().length === 0) {
          <div class="dps-empty" data-testid="dps-empty">{{ 'battle.damage.empty' | translate }}</div>
        } @else {
          @if (!embedded()) {
            <div class="dps-total" data-testid="dps-total">
              <span>{{ 'battle.damage.total' | translate }}</span>
              <b>{{ compactTotal() }}@if (totalDpsText(); as totalDps) { · {{ totalDps }} {{ 'battle.damage.dps' | translate }} }</b>
            </div>
          }
          <div class="dps-list" [hidden]="embedded() && selectedKey()" (mouseleave)="hoveredKey.set(null)">
            <table [attr.aria-label]="'battle.damage.title' | translate">
              <thead>
                <tr>
                  <th scope="col">{{ 'battle.damage.source' | translate }}</th>
                  <th scope="col">{{ 'battle.damage.totalDamage' | translate }}</th>
                  <th scope="col">{{ 'battle.damage.ofDamage' | translate }}</th>
                  <th scope="col">{{ 'battle.damage.dps' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of rows(); track row.id) {
                  <tr class="dps-row" [attr.data-key]="row.id"
                    [class.active]="selectedKey() === row.id"
                    (mouseenter)="hoveredKey.set(row.id)" (click)="select(row.id)">
                    <td class="dps-name">
                      <button type="button" [attr.aria-expanded]="activeDetail()?.id === row.id"
                        [attr.aria-controls]="activeDetail()?.id === row.id ? 'battle-dps-detail' : null"
                        (focus)="focusedKey.set(row.id)" (blur)="focusedKey.set(null)">
                        {{ row.entry.skillKey | translate }}@if (row.partText) { · {{ row.partText }} }
                      </button>
                      <span class="dps-fill" [style.width.%]="row.entry.ratio * 100" aria-hidden="true"></span>
                    </td>
                    <td class="dps-val">{{ row.compactDamage }}</td>
                    <td>{{ row.percentText }}</td>
                    <td>{{ row.compactDps ?? '—' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          @if (activeDetail(); as detail) {
            <section id="battle-dps-detail" class="dps-detail" data-testid="dps-detail">
              <div class="dps-detail-head">
                <b>{{ detail.entry.skillKey | translate }}@if (detail.partText) { · {{ detail.partText }} }</b>
                @if (selectedKey()) {
                  <button roButton type="button" (click)="restoreList($event)">{{ 'battle.replay.return' | translate }}</button>
                }
              </div>
              <dl class="dps-detail-rows">
                <dt>{{ 'battle.damage.totalDamage' | translate }}</dt>
                <dd>{{ detail.compactDamage }}</dd>
                @if (detail.compactDps !== null) {
                  <dt>{{ 'battle.damage.dps' | translate }}</dt>
                  <dd>{{ detail.compactDps }}</dd>
                }
                @if (detail.entry.maxHit && detail.entry.maxHit > 0) {
                  <dt>{{ 'battle.damage.highestHit' | translate }}</dt>
                  <dd data-testid="dps-max-hit">{{ formatWhole(detail.entry.maxHit) }}</dd>
                }
                <dt>{{ 'battle.damage.ofDamage' | translate }}</dt>
                <dd>{{ precisePercent(detail.entry.ratio) }}</dd>
                @if (detail.entry.sinceSec !== undefined) {
                  <dt>{{ 'battle.damage.dealingDamageSince' | translate }}</dt>
                  <dd>{{ firstHit(detail.entry.sinceSec) }}</dd>
                }
              </dl>
            </section>
          }
        }
      </div>
    </ro-window>
  `,
  styles: `
    ro-window { max-block-size: var(--dps-window-height, none); }
    ro-window.embedded { border: 0; box-shadow: none; background: transparent; }
    .dps { display: grid; gap: 5px; padding: 6px; color: var(--ro-text); font-size: var(--fs-sm); }
    .embedded .dps { padding: 0; font-size: 13px; }
    .dps-empty { font-size: var(--fs-sm); }
    .dps-list { max-block-size: var(--dps-list-height, 132px); overflow: auto; overscroll-behavior: contain; }
    .embedded .dps-list { max-block-size: var(--battle-dps-list-height, 184px); touch-action: pan-y; }
    .embedded .dps-row { height: 32px; cursor: pointer; }
    .embedded .dps-row:nth-child(even):not(:hover, :focus-within, .active) td { background: var(--ro-panel-2); }
    .embedded th { block-size: var(--battle-dps-head-height, 24px); box-sizing: border-box; padding-block: 0; }
    .embedded .dps-name { padding-block: 0; }
    .embedded .dps-name button { min-block-size: 31px; }
    .embedded .dps-val { font-weight: 700; }
    table { width: 100%; table-layout: fixed; border-collapse: separate; border-spacing: 0; }
    th { position: sticky; top: 0; z-index: 1; background: var(--ro-panel-2); color: var(--ro-blue-3); }
    :is(th, td) { padding: 3px 4px; text-align: end; overflow-wrap: anywhere; }
    th:first-child { text-align: start; inline-size: 36%; }
    td { border-block-end: 1px solid var(--ro-line); font-variant-numeric: tabular-nums; }
    tr:is(:hover, :focus-within, .active) td { background-color: var(--ro-hover); }
    .dps-name { position: relative; padding: 0 4px 3px; text-align: start; }
    .dps-name button {
      display: block; min-block-size: 28px; width: 100%; padding: 0; font: inherit; font-weight: 700;
      color: inherit; text-align: start; border: 0; background: none; cursor: pointer; overflow-wrap: anywhere;
    }
    .embedded .dps-detail-head button { min-block-size: 44px; min-inline-size: 44px; }
    .dps-fill { position: absolute; inset: auto auto 2px 0; block-size: 2px; background: var(--ro-blue-fill); pointer-events: none; }
    .dps-total { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 2px 6px; font-weight: 700; }
    .embedded .dps-detail, .embedded .dps-empty { margin: 5px 8px; }
    .dps-detail { padding: 5px 8px; border-radius: 6px; background: var(--ro-panel-2); }
    .dps-detail-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
    .dps-detail-rows { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 2px 6px; margin: 4px 0 0; font-variant-numeric: tabular-nums; }
    .dps-detail-rows dd { margin: 0; font-weight: 700; }
  `,
})
export class DpsMeterComponent {
  private readonly preferences = inject(PlayerPreferencesRepository);
  private readonly translate = inject(TranslateService);
  readonly view = input.required<DpsView>();
  /** 抽屜已有標題，點按來源時改以完整寬度顯示詳情。 */
  readonly embedded = input(false);
  protected readonly hoveredKey = signal<string | null>(null);
  protected readonly focusedKey = signal<string | null>(null);
  protected readonly selectedKey = signal<string | null>(null);
  protected readonly firstHit = formatDamageSince;
  protected readonly precisePercent = (ratio: number) => formatDpsPercent(ratio, true);

  protected readonly rows = computed<readonly DpsRowModel[]>(() => this.view().entries.map((entry, index) => ({
    id: entry.key ?? `${entry.skillKey}#${index}`,
    entry,
    partText: entry.part ? translateDamagePart(entry.part, key => this.translate.t(key)) : '',
    percentText: formatDpsPercent(entry.ratio),
    compactDamage: this.formatWhole(entry.damage),
    compactDps: entry.dps === undefined ? null : this.formatWhole(entry.dps),
  })));

  protected readonly compactTotal = computed(() => this.formatWhole(this.view().totalDamage));

  protected readonly totalDpsText = computed(() => {
    const dps = this.view().totalDps;
    return dps === undefined ? null : this.formatWhole(dps);
  });

  protected readonly activeDetail = computed(() => {
    const key = this.selectedKey() ?? (this.embedded() ? null : this.focusedKey() ?? this.hoveredKey());
    return this.rows().find(row => row.id === key) ?? null;
  });

  /** 點按或以鍵盤啟用來源時固定詳情。 */
  protected select(id: string): void {
    this.selectedKey.set(this.selectedKey() === id ? null : id);
  }

  /** 回到列表並將鍵盤焦點交還原來源。 */
  protected restoreList(event: Event): void {
    const list = (event.currentTarget as HTMLElement).closest('.dps')?.querySelector<HTMLElement>('.dps-list');
    const row = Array.from(list?.querySelectorAll<HTMLElement>('.dps-row') ?? [])
      .find(element => element.dataset['key'] === this.selectedKey());
    this.selectedKey.set(null);
    this.hoveredKey.set(null);
    requestAnimationFrame(() => row?.querySelector('button')?.focus());
  }

  /** 傷害與 DPS 從一千開始縮寫，並套用原始數字偏好。 */
  protected formatWhole(value: number): string {
    return formatCompactNumber(value, this.preferences.preferences().numberDisplay, 1_000);
  }
}
