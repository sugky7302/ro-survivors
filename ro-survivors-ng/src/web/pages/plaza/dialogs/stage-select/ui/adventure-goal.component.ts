import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import {
  goalProgress, listEntryGoals, sameGoal, type AdventureGoal, type GoalAccount, type GoalProgress,
} from '@game/stages';
import { getMonster } from '@game/monsters';
import { getStageEncounters, type WorldEntry } from '@game/stages';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';

/** 一個候選目標的顯示資料。 */
interface GoalRow {
  readonly progress: GoalProgress;
  readonly name: string;
  readonly from: string;
  readonly percent: number;
  readonly tracked: boolean;
}

/** 在關卡資訊顯示本區可追蹤的卡片與造型，並標出目前追蹤的目標進度。 */
@Component({
  selector: 'ro-adventure-goal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  template: `
    @if (rows().length) {
      <h4>{{ 'stage.goal.title' | translate }}</h4>
      @if (trackedRow(); as row) {
        <div class="tracked" [attr.data-goal]="row.progress.goal.kind + ':' + row.progress.goal.id">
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
            <span>{{ row.name }}</span>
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
      return [{
        progress, from, name: this.i18n.translate(progress.nameKey),
        percent: Math.round(100 * progress.current / progress.target), tracked: sameGoal(progress.goal, tracked),
      }];
    });
  });
  protected readonly trackedRow = computed(() => this.rows().find(row => row.tracked));

  /** 同一目標再按一次就取消追蹤。 */
  protected toggle(row: GoalRow): void {
    this.trackChanged.emit(row.tracked ? null : row.progress.goal);
  }

  private monsterName(id: string): string {
    const source = getStageEncounters(this.expanded())[id];
    return this.i18n.translate(getMonster(source?.monsterAlias ?? id)?.name ?? source?.monster?.name ?? id);
  }
}
