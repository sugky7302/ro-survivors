import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import {
  goalProgress, listEntryGoals, sameGoal, type AdventureGoal, type GoalAccount, type GoalProgress,
} from '@game/stages';
import { getCardArtworkPath, getCardById, getExpandedCardById, isExpandedCard } from '@game/items';
import { AssetManifestService, resolveManifestItemIconUrl } from '@web/adapters/assets';
import { getMonster } from '@game/monsters';
import { getStageEncounters, type WorldEntry } from '@game/stages';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';
import { cosmeticDefinition } from '@game/inventory';
import { RoQualityTooltipDirective, type QualityTooltipContent } from '@web/ui/controls';
import { stageCardTooltip } from './stage-card-tooltip';

const slotLabels = {
  head_top: 'equipment.slot.headTop',
  head_mid: 'equipment.slot.headMid',
  head_low: 'equipment.slot.headLow',
  weapon: 'equipment.slot.weapon',
  shield: 'equipment.slot.shield',
} as const;

/** 一個候選目標的顯示資料。 */
interface GoalRow {
  readonly progress: GoalProgress;
  readonly name: string;
  readonly tooltip: QualityTooltipContent;
  readonly from: string;
  readonly percent: number;
  readonly tracked: boolean;
}

/** 在關卡資訊顯示本區可追蹤的卡片與造型，並標出目前追蹤的目標進度。 */
@Component({
  selector: 'ro-adventure-goal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, RoQualityTooltipDirective],
  template: `
    @if (rows().length) {
      <h4>{{ 'stage.goal.title' | translate }}</h4>
      @if (trackedRow(); as row) {
        <div class="tracked" tabindex="0" [roQualityTooltip]="row.tooltip" [attr.data-goal]="row.progress.goal.kind + ':' + row.progress.goal.id">
          <b>★ {{ row.name }}</b>
          @if (row.progress.target > 1) {
            <div class="bar" role="progressbar" [attr.aria-valuenow]="row.progress.current"
              [attr.aria-valuemax]="row.progress.target"><i [style.width.%]="row.percent"></i></div>
            <span>{{ row.progress.current }} / {{ row.progress.target }}</span>
          } @else {
            <span>{{ (row.progress.done ? 'stage.goal.done' : 'stage.goal.notYet') | translate }}</span>
          }
          @if (row.from) { <small>{{ 'stage.goal.from' | translate: { monsters: row.from } }}</small> }
        </div>
      }
      <ul>
        @for (row of rows(); track row.progress.goal.kind + row.progress.goal.id) {
          <li [class.on]="row.tracked">
            <span tabindex="0" [roQualityTooltip]="row.tooltip">{{ row.name }}</span>
            <small>{{ ('stage.goal.source.' + row.progress.source) | translate }}
              @if (row.progress.target > 1) { · {{ row.progress.current }}/{{ row.progress.target }} }
              @else if (row.progress.done) { · ✓ }</small>
            <button type="button" [attr.aria-pressed]="row.tracked" (click)="toggle(row)">
              {{ (row.tracked ? 'stage.goal.untrack' : 'stage.goal.track') | translate }}
            </button>
          </li>
        }
      </ul>
    }
  `,
  styles: `
    :host { display: block; font-size: var(--fs-xs); }
    ul { list-style: none; margin: 4px 0 0; padding: 0; display: grid; gap: 3px; }
    li { display: flex; gap: 6px; align-items: center; padding: 3px 6px; border-radius: 6px;
      border: 1px solid var(--ro-line); background: var(--ro-surface); }
    li.on { border-color: light-dark(#85530a, #ffd992); }
    li small { color: var(--ro-muted); margin-inline-start: auto; }
    button { border: none; background: none; color: var(--ro-blue-3); cursor: pointer; font: inherit; padding: 0; }
    button:hover { text-decoration: underline; }
    .tracked { display: grid; gap: 3px; padding: 6px 8px; border-radius: 6px; border: 1px solid var(--ro-line);
      background: var(--ro-surface); }
    .bar { height: 8px; border-radius: 4px; background: var(--ro-line); overflow: hidden; }
    .bar i { display: block; height: 100%; background: light-dark(#85530a, #ffd992); }
  `,
})
export class AdventureGoalComponent {
  private readonly assets = inject(AssetManifestService);
  private readonly i18n = inject(TranslateService);
  readonly entry = input.required<WorldEntry>();
  readonly expanded = input(false);
  readonly account = input.required<GoalAccount>();
  readonly tracked = input<AdventureGoal | undefined>();
  readonly trackChanged = output<AdventureGoal | null>();

  protected readonly rows = computed<readonly GoalRow[]>(() => {
    const account = this.account();
    const tracked = this.tracked();
    return listEntryGoals(this.entry(), this.expanded()).flatMap(candidate => {
      const progress = goalProgress(candidate, account);
      if (!progress) return [];
      const from = candidate.monsters.map(id => this.monsterName(id)).join('、');
      const name = this.i18n.translate(progress.nameKey);
      return [{
        progress, from, name, tooltip: this.goalTooltip(progress, name, from),
        percent: Math.round(100 * progress.current / progress.target), tracked: sameGoal(progress.goal, tracked),
      }];
    });
  });
  protected readonly trackedRow = computed(() => this.rows().find(row => row.tracked));

  /** 同一目標再按一次就取消追蹤。 */
  protected toggle(row: GoalRow): void {
    this.trackChanged.emit(row.tracked ? null : row.progress.goal);
  }

  /** 顯示卡片效果或造型部位，並列出該入口的取得方式。 */
  private goalTooltip(progress: GoalProgress, title: string, from: string): QualityTooltipContent {
    const { goal, source } = progress;
    const lines = [this.i18n.t('stage.goal.source.' + source)];
    if (from) lines.push(this.i18n.t('stage.goal.from', { monsters: from }));
    if (goal.kind === 'card') {
      const card = stageCardTooltip(goal.id, title, this.i18n);
      const definition = getCardById(goal.id) ?? getExpandedCardById(goal.id);
      const subtitle = definition
        ? card.body?.subtitle + ' · ' + this.i18n.t('card.filter.' + definition.compound)
        : card.body?.subtitle;
      const path = getCardArtworkPath(goal.id);
      const icon = isExpandedCard(goal.id) ? path : this.assets.resolveUrl(path);
      return { ...card, body: { ...card.body, subtitle, icon, lines: [...(card.body?.lines ?? []), ...lines] } };
    }
    const slot = cosmeticDefinition(goal.id)?.slot;
    const subtitle = [this.i18n.t('character.tabs.cosmetics')];
    if (slot) subtitle.push(this.i18n.t(slotLabels[slot]));
    const manifest = this.assets.manifest();
    const icon = (manifest && resolveManifestItemIconUrl(manifest, goal.id, this.assets.base()))
      ?? this.assets.resolveUrl(`items/${goal.id}.png`);
    return { title, body: { icon, subtitle: subtitle.join(' · '), lines, plainLines: true } };
  }

  /** 將來源魔物別名轉為目前語系的顯示名稱。 */
  private monsterName(id: string): string {
    const source = getStageEncounters(this.expanded())[id];
    return this.i18n.translate(getMonster(source?.monsterAlias ?? id)?.name ?? source?.monster?.name ?? id);
  }
}
