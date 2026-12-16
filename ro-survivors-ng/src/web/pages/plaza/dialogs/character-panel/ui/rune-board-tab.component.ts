/**
 * 角色面板 — 符文盤分頁。
 * 顯示容量與符文點數、盤面組，列出可用符文並提供放上、移除、升級與降級。
 * 尚未建立符文盤的角色可一鍵把舊天賦轉成符文盤。
 */

import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import type { Character } from '@game/characters';
import {
  BOARD_RUNES, MAX_LAYOUTS, TALENT_BRANCHES_BY_JOB, addLayout, availableRuneIds, boardCapacity, characterRuneBoard,
  downgradeRune, levelCost, maxRuneLevel, migrateTalentsToBoard, ownRune, placeRune, removeRune, resonantSchools,
  runeBoardContext, runeLevel, runePointsFree, runePointsTotal, switchLayout, upgradeCost, upgradeRune, usedCapacity,
  type RuneBoardResult, type RuneBoardState,
} from '@game/skills';
import { TranslatePipe } from '@web/adapters/locale';
import { RoButtonDirective } from '@web/ui/controls';

/** 清單中的一顆符文。 */
interface RuneRow {
  readonly id: string;
  readonly nameKey: string;
  readonly level: number;
  readonly max: number;
  readonly cost: number;
  readonly placed: boolean;
  readonly resonant: boolean;
  readonly upgradeCost: number;
}

/** 同一流派的符文群組。 */
interface RuneGroup {
  readonly id: string;
  readonly nameKey: string | undefined;
  readonly resonant: boolean;
  readonly rows: readonly RuneRow[];
}

@Component({
  selector: 'ro-rune-board-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, RoButtonDirective],
  template: `
    <div class="cp-tab-scroll rb">
      @if (board(); as state) {
        <div class="rb-summary" data-testid="rune-summary">
          <span>{{ 'character.runeBoard.capacity' | translate: { used: used(), total: capacity() } }}</span>
          <span>{{ 'character.runeBoard.points' | translate: { free: freePoints(), total: totalPoints() } }}</span>
        </div>
        <div class="rb-layouts">
          @for (layout of state.layouts; track $index) {
            <button type="button" class="rb-pill" [class.active]="state.active === $index"
              [attr.aria-pressed]="state.active === $index" (click)="apply(switchTo($index))">
              {{ 'character.runeBoard.layout' | translate: { n: $index + 1 } }}
            </button>
          }
          @if (state.layouts.length < maxLayouts) {
            <button type="button" class="rb-pill" data-testid="add-layout" (click)="apply(newLayout())">＋</button>
          }
        </div>
        @if (message(); as text) {
          <p class="rb-note" role="status">{{ text | translate }}</p>
        }
        @for (group of groups(); track group.id) {
          <section class="rb-group">
            <h3>
              {{ (group.nameKey ?? 'character.runeBoard.generic') | translate }}
              @if (group.resonant) { <span class="rb-tag">{{ 'character.runeBoard.resonance' | translate }}</span> }
            </h3>
            @for (row of group.rows; track row.id) {
              <div class="rb-row" [class.placed]="row.placed" [attr.data-rune]="row.id">
                <span class="rb-name">{{ row.nameKey | translate }}</span>
                <span class="rb-level">{{ 'character.runeBoard.level' | translate: { n: row.level, max: row.max } }}</span>
                <span class="rb-cost">{{ 'character.runeBoard.cost' | translate: { n: row.cost } }}</span>
                <span class="rb-actions">
                  <button type="button" roButton size="small" [disabled]="row.level <= 1" (click)="apply(down(row.id))"
                    [attr.aria-label]="'character.runeBoard.downgrade' | translate">−</button>
                  <button type="button" roButton size="small" [disabled]="row.level >= row.max" (click)="apply(up(row.id))"
                    [attr.aria-label]="'character.runeBoard.upgrade' | translate">＋{{ row.upgradeCost }}</button>
                  <button type="button" roButton size="small" (click)="apply(toggle(row.id, row.placed))">
                    {{ (row.placed ? 'character.runeBoard.remove' : 'character.runeBoard.place') | translate }}
                  </button>
                </span>
              </div>
            }
          </section>
        }
      } @else {
        <p>{{ 'character.runeBoard.intro' | translate }}</p>
        <button type="button" roButton data-testid="enable-rune-board" (click)="enable()">
          {{ 'character.runeBoard.enable' | translate }}
        </button>
      }
    </div>
  `,
  styles: `
    .rb-summary { display: flex; gap: 16px; flex-wrap: wrap; font-weight: 600; margin-bottom: 8px; }
    .rb-layouts { display: flex; gap: 6px; margin-bottom: 8px; }
    .rb-pill { border: 1px solid var(--ro-line); background: var(--ro-surface); border-radius: 999px; padding: 2px 12px; cursor: pointer; }
    .rb-pill.active { background: var(--ro-accent, #3b6fd6); color: #fff; }
    .rb-note { color: var(--ro-danger, #b3261e); margin: 4px 0; }
    .rb-group h3 { margin: 12px 0 4px; font-size: var(--fs-md); }
    .rb-tag { margin-left: 6px; font-size: var(--fs-sm); color: var(--ro-accent, #3b6fd6); }
    .rb-row { display: grid; grid-template-columns: 1fr auto auto auto; gap: 8px; align-items: center; padding: 3px 0; border-bottom: 1px solid var(--ro-line); }
    .rb-row.placed { background: color-mix(in srgb, var(--ro-accent, #3b6fd6) 12%, transparent); }
    .rb-actions { display: inline-flex; gap: 4px; }
  `,
})
export class RuneBoardTabComponent {
  readonly character = input.required<Character>();
  readonly boardChange = output<RuneBoardState>();
  readonly maxLayouts = MAX_LAYOUTS;
  readonly message = signal<string | undefined>(undefined);

  readonly context = computed(() => runeBoardContext(this.character()));
  readonly board = computed(() => characterRuneBoard(this.character()));
  readonly capacity = computed(() => boardCapacity(this.context()));
  readonly totalPoints = computed(() => runePointsTotal(this.context()));
  readonly freePoints = computed(() => {
    const state = this.board();
    return state ? runePointsFree(state, this.context()) : 0;
  });
  readonly used = computed(() => {
    const state = this.board();
    return state ? usedCapacity(state.layouts[state.active] ?? [], state.levels) : 0;
  });

  /** 依流派分組的符文清單，通用與稀有符文放在最前。 */
  readonly groups = computed<readonly RuneGroup[]>(() => {
    const state = this.board();
    if (!state) return [];
    const layout = state.layouts[state.active] ?? [];
    const resonant = resonantSchools(layout);
    const byGroup = new Map<string, RuneRow[]>();
    for (const id of availableRuneIds(state, this.character())) {
      const rune = BOARD_RUNES[id];
      if (!rune) continue;
      const level = runeLevel(rune, state.levels);
      const key = rune.school ?? '';
      const rows = byGroup.get(key) ?? [];
      rows.push({
        id, nameKey: rune.nameKey, level, max: maxRuneLevel(rune), cost: levelCost(rune, level),
        placed: layout.includes(id), resonant: Boolean(rune.school && resonant.has(rune.school)), upgradeCost: upgradeCost(level),
      });
      byGroup.set(key, rows);
    }
    return [...byGroup].sort(([a], [b]) => (a === '' ? -1 : b === '' ? 1 : a.localeCompare(b))).map(([school, rows]) => {
      const [job, branch] = school.split('.');
      return {
        id: school || 'generic', rows, resonant: resonant.has(school),
        nameKey: school ? TALENT_BRANCHES_BY_JOB[job]?.[Number(branch)]?.nameKey : undefined,
      };
    });
  });

  /** 一鍵把舊天賦轉成符文盤。 */
  enable(): void {
    this.boardChange.emit(migrateTalentsToBoard(this.character()));
  }

  /** 放上或移除符文。職業線上的職業符文先補進庫存。 */
  toggle(id: string, placed: boolean): RuneBoardResult {
    const state = this.board();
    if (!state) return { ok: false, reason: 'layoutIndex' };
    return placed ? removeRune(state, this.context(), id) : placeRune(ownRune(state, id), this.context(), id);
  }

  /** 升級，花費符文點數。 */
  up(id: string): RuneBoardResult {
    const state = this.board();
    return state ? upgradeRune(ownRune(state, id), this.context(), id) : { ok: false, reason: 'layoutIndex' };
  }

  /** 降級，點數全額退回。 */
  down(id: string): RuneBoardResult {
    const state = this.board();
    return state ? downgradeRune(state, id) : { ok: false, reason: 'layoutIndex' };
  }

  /** 切換盤面組。 */
  switchTo(index: number): RuneBoardResult {
    const state = this.board();
    return state ? switchLayout(state, index) : { ok: false, reason: 'layoutIndex' };
  }

  /** 新增一組空白盤面。 */
  newLayout(): RuneBoardResult {
    const state = this.board();
    return state ? addLayout(state) : { ok: false, reason: 'layoutIndex' };
  }

  /** 成功就送出新盤面，失敗顯示原因。 */
  apply(result: RuneBoardResult): void {
    if (result.ok) {
      this.message.set(undefined);
      this.boardChange.emit(result.state);
    } else {
      this.message.set(`character.runeBoard.error.${result.reason}`);
    }
  }
}
