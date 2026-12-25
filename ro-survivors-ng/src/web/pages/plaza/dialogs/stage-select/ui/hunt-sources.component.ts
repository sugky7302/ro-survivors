import { ChangeDetectionStrategy, Component, computed, inject, input, model, output } from '@angular/core';
import { getEquipmentById } from '@game/equipment';
import { getCardById, getExpandedCardById, JEWEL_COLOR_META } from '@game/items';
import { getMonster } from '@game/monsters';
import {
  getStageEncounters, huntMobGearChance, huntChance, huntRewards, listHuntSources, type DifficultyConfig, type HuntSource,
} from '@game/stages';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';
import { stageTranslationKey } from '@web/ui/stage';

/** 依物品種類取得本地化名稱。數字編號只在同類物品中唯一。 */
function itemName(row: HuntSource): string {
  if (typeof row.id === 'string') return JEWEL_COLOR_META[row.id].name;
  const item = row.kind === 'gear' ? getEquipmentById(row.id) : getCardById(row.id) ?? getExpandedCardById(row.id);
  return item?.englishName ?? item?.name ?? String(row.id);
}

/** 顯示本區掉落並依名稱或編號反查所有已開放的狩獵入口。跳轉只改變選區。 */
@Component({
  selector: 'ro-hunt-sources',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  template: `
    @if (showSearch()) {
      <label class="search-control" for="expedition-hunt-query">
        <span class="search-icon" aria-hidden="true"></span>
        <b>{{ 'stage.hunt.find' | translate }}</b>
        <input id="expedition-hunt-query" type="search" [placeholder]="'stage.hunt.search' | translate"
          [value]="query()" (input)="query.set($any($event.target).value)" />
      </label>
    }
    @if (showSearch() && query().trim()) {
      <div class="results">
        @for (row of matches(); track $index) {
          <button type="button" [attr.data-source]="row.stageId" (click)="select(row.stageId)">
            <b>{{ row.name }}</b>
            <span>{{ stageText(row.stageId) | translate }} · {{ row.enemy }}</span>
            @if (row.random) { <small>{{ 'stage.hunt.random' | translate }}</small> }
          </button>
        } @empty { <p>{{ 'stage.hunt.none' | translate }}</p> }
      </div>
    }
    @if (showRegional() && regional().length) {
      <div class="local">
        @for (row of regional(); track row.id) {
          <div [attr.data-drop]="row.id">
            <small>{{ (row.shared ? 'stage.hunt.shared' : 'stage.hunt.exclusive') | translate }}</small>
            <button type="button" (click)="query.set(row.name)">{{ row.name }}</button>
            <span>{{ row.enemy }}</span>
            @if (row.chance !== undefined) { <strong>{{ row.chance }}%</strong> }
          </div>
        }
      </div>
    }
  `,
  styles: `
    :host { display: grid; gap: 6px; font-size: var(--fs-xs); min-width: 0; }
    .search-control {
      display: flex; flex-wrap: nowrap; align-items: center; gap: 8px; min-height: 34px;
      padding-inline: 9px; border: 1px solid var(--ro-line); border-radius: 10px;
      background: var(--ro-surface); color: var(--ro-blue-3);
    }
    .search-control:focus-within { border-color: var(--ro-blue-2); }
    .search-control b { flex: none; }
    .search-icon { width: 11px; height: 11px; border: 1.5px solid currentColor; border-radius: 50%; position: relative; }
    .search-icon::after { content: ''; position: absolute; width: 5px; height: 1.5px; background: currentColor; bottom: -2px; right: -4px; transform: rotate(45deg); }
    .search-control input { border: 0; min-width: 0; width: 100%; }
    .search-control input:focus-visible { outline-offset: 1px; }
    label, .local div, .results button { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
    input { flex: 1; min-width: 96px; padding: 6px 8px; border: 1px solid var(--ro-line);
      color: inherit; border-radius: 6px; background: var(--ro-surface); font: inherit; }
    .local, .results { background: var(--ro-surface); border-radius: 6px; border: 1px solid var(--ro-line); }
    .local div, .results button { padding: 5px 7px; }
    .local div + div, .results button + button { border-top: 1px solid var(--ro-line); }
    .results { max-height: 180px; overflow: auto; }
    button { border: none; background: none; color: var(--ro-blue-3); cursor: pointer; font: inherit; padding: 0; }
    button:hover, .local button { text-decoration: underline; }
    .results button { width: 100%; text-align: left; }
    span { color: var(--ro-muted); margin-inline-start: auto; }
    small { color: light-dark(#85530a, #ffd992); font-weight: bold; }
  `,
})
export class HuntSourcesComponent {
  private readonly i18n = inject(TranslateService);
  readonly expanded = input.required<boolean>();
  readonly stage = input.required<string>();
  readonly tier = input.required<number>();
  readonly config = input.required<DifficultyConfig>();
  readonly chosen = output<string>();
  readonly query = model('');
  readonly showSearch = input(true);
  readonly showRegional = input(true);
  protected readonly stageText = stageTranslationKey;
  private readonly sources = computed(() => listHuntSources(this.expanded()));
  protected readonly matches = computed(() => {
    const needle = this.query().trim().toLowerCase();
    return this.sources().flatMap(row => {
      const name = this.i18n.translate(itemName(row));
      return name.toLowerCase().includes(needle) || String(row.id) === needle
        ? [{ ...row, name, enemy: this.monsterName(row.monster) }] : [];
    });
  });
  protected readonly regional = computed(() => {
    const rewards = huntRewards(this.config(), this.tier(), true);
    return this.sources().flatMap(row => {
      const rule = row.regional;
      if (!rule || row.stageId !== this.stage()) return [];
      const rate = rule.kind === 'gear'
        ? row.boss || !row.gearRate ? undefined : huntMobGearChance(row.gearRate, rewards)
        : huntChance(rule, rewards, !!this.config().easy, row.boss);
      const chance = rate === undefined ? undefined : Number((100 * rate).toFixed(4));
      return [{ id: row.id, name: this.i18n.translate(itemName(row)), enemy: this.monsterName(row.monster),
        shared: rule.entries.length > 1, chance }];
    });
  });

  /** 依遭遇別名顯示來源魔物，包含擴充及共用外觀的頭目。 */
  private monsterName(id: string): string {
    const source = getStageEncounters(this.expanded())[id];
    return this.i18n.translate(getMonster(source?.monsterAlias ?? id)?.name ?? source?.monster?.name ?? id);
  }

  /** 導向目標後收起搜尋結果，保留關卡本身的資格檢查。 */
  protected select(stage: string): void {
    this.query.set('');
    this.chosen.emit(stage);
  }
}
