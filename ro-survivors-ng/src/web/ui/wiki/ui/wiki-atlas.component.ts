import { ChangeDetectionStrategy, Component, computed, inject, input, ViewEncapsulation } from '@angular/core';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';
import { ExpandedContentSetting } from '@web/adapters/settings';
import { listBestiary, listEventAtlas, listTalentAtlas } from '../model/wiki-atlas';
import { normalizeWikiQuery } from '../model/wiki.catalog';

/** 本元件負責的章節。 */
export const WikiAtlasSection = {
  Monsters: 'monsters',
  Talents: 'talents',
  Events: 'events',
  Saves: 'saves',
} as const;

/** 圖鑑元件可顯示的章節識別碼。 */
export type WikiAtlasSection = (typeof WikiAtlasSection)[keyof typeof WikiAtlasSection];

/** 由遊戲資料產生魔物、天賦與活動圖鑑，並說明本機存檔。 */
@Component({
  selector: 'ro-wiki-atlas',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  template: `
    @switch (noMatches() ? null : section()) {
      @case (null) {
        <div class="wk-tip info" role="status">{{ 'wiki.atlas.noResults' | translate }}</div>
      }
      @case ('monsters') {
        <section class="stg-sec wk-box">
          <h4 class="box-title">{{ 'wiki.atlas.monsters' | translate }} <span class="wk-count">{{ monsters().length }}</span></h4>
          <div class="wk-table-wrap">
            <table class="wk-table">
              <thead><tr>
                <th scope="col">{{ 'wiki.atlas.name' | translate }}</th>
                <th scope="col">{{ 'wiki.atlas.element' | translate }}</th>
                <th scope="col">{{ 'wiki.atlas.weakness' | translate }}</th>
                <th scope="col">{{ 'wiki.atlas.race' | translate }}</th>
                <th scope="col">{{ 'wiki.atlas.size' | translate }}</th>
                <th scope="col">{{ 'wiki.atlas.foundIn' | translate }}</th>
              </tr></thead>
              <tbody>
                @for (row of monsters(); track row.id) {
                  <tr data-monster>
                    <td>@if (row.boss) { <span aria-hidden="true">👑 </span> }{{ row.nameKey | translate }}</td>
                    <td>@if (row.elementKey) { {{ row.elementKey | translate }} {{ row.elementLevel }} } @else { — }</td>
                    <td>@for (key of row.weakKeys; track key; let last = $last) { {{ key | translate }}@if (!last) { · } } @empty { — }</td>
                    <td>@if (row.raceKey) { {{ row.raceKey | translate }} } @else { — }</td>
                    <td>@if (row.sizeKey) { {{ row.sizeKey | translate }} } @else { — }</td>
                    <td>@for (key of row.stageKeys; track key; let last = $last) { {{ key | translate }}@if (!last) { · } }</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      }
      @case ('talents') {
        @for (group of talents(); track group.jobKey) {
          <details class="stg-sec wk-box" [open]="!!normalizedQuery()">
            <summary class="box-title">{{ group.jobKey | translate }} <span class="wk-count">{{ group.talents.length }}</span></summary>
            <ul>
              @for (talent of group.talents; track talent.id) {
                <li data-talent><b>{{ talent.nameKey | translate }}</b>
                  <small>{{ 'wiki.atlas.maxRank' | translate: { n: talent.maxRank } }}</small>
                  <p class="wk-p">{{ talent.descriptionKey | translate }}</p></li>
              }
            </ul>
          </details>
        }
      }
      @case ('events') {
        @for (event of events(); track event.id) {
          <section class="stg-sec wk-box" data-event>
            <h4 class="box-title">{{ event.nameKey | translate }}
              <span class="wk-count">{{ (event.special ? 'wiki.atlas.special' : 'wiki.atlas.season') | translate }}</span></h4>
            <p class="wk-p"><b>{{ 'wiki.atlas.bosses' | translate }}</b>
              @for (key of event.bossKeys; track $index; let last = $last) { {{ key | translate }}@if (!last) { · } }</p>
            @if (event.monsterKeys.length) {
              <p class="wk-p"><b>{{ 'wiki.atlas.monsters' | translate }}</b>
                @for (key of event.monsterKeys; track $index; let last = $last) { {{ key | translate }}@if (!last) { · } }</p>
            }
          </section>
        }
      }
      @case ('saves') {
        <section class="stg-sec wk-box">
          <h4 class="box-title">{{ 'wiki.atlas.savesTitle' | translate }}</h4>
          <p class="wk-p">{{ 'wiki.atlas.savesLocal' | translate }}</p>
          <p class="wk-p">{{ 'wiki.atlas.savesTransfer' | translate }}</p>
          <p class="wk-p">{{ 'wiki.atlas.savesBackup' | translate }}</p>
          <div class="wk-tip warn">{{ 'wiki.atlas.savesWarning' | translate }}</div>
        </section>
      }
    }
  `,
})
export class WikiAtlasComponent {
  private readonly i18n = inject(TranslateService);
  private readonly expanded = inject(ExpandedContentSetting);

  readonly section = input.required<WikiAtlasSection>();
  readonly searchQuery = input('');
  /** 章節名稱或關鍵字命中時，沒有相符條目仍可瀏覽整章。 */
  readonly chapterMatches = input(false);

  protected readonly normalizedQuery = computed(() => normalizeWikiQuery(this.searchQuery()));
  private readonly matches = computed(() => {
    const tokens = this.normalizedQuery().split(/\s+/);
    return (...keys: readonly string[]): boolean => {
      const haystack = normalizeWikiQuery(keys.map(key => this.i18n.t(key)).join(' '));
      return tokens.every(token => haystack.includes(token));
    };
  });

  private readonly bestiary = computed(() => listBestiary(this.expanded.enabled()));

  /** 空白查詢或僅命中章節時提供完整清單。 */
  private narrow<T>(rows: readonly T[], keys: (row: T) => readonly string[]): readonly T[] {
    if (!this.normalizedQuery()) return rows;
    const match = this.matches();
    const hits = rows.filter(row => match(...keys(row)));
    return hits.length || !this.chapterMatches() ? hits : rows;
  }

  protected readonly monsters = computed(() =>
    this.narrow(this.bestiary(), row => [row.nameKey, ...row.stageKeys]));

  protected readonly talents = computed(() => {
    const groups = listTalentAtlas();
    if (!this.normalizedQuery()) return groups;
    const match = this.matches();
    const hits = groups
      .map(group => ({ ...group, talents: group.talents.filter(talent => match(group.jobKey, talent.nameKey)) }))
      .filter(group => group.talents.length);
    return hits.length || !this.chapterMatches() ? hits : groups;
  });

  protected readonly events = computed(() =>
    this.narrow(listEventAtlas(this.expanded.enabled()), row => [row.nameKey, ...row.bossKeys, ...row.monsterKeys]));

  protected readonly noMatches = computed(() => {
    if (!this.normalizedQuery()) return false;
    switch (this.section()) {
      case 'monsters': return !this.monsters().length;
      case 'talents': return !this.talents().length;
      case 'events': return !this.events().length;
      case 'saves': return false;
    }
  });
}
