import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Output, computed, input } from '@angular/core';
import {
  TOWER_CURSES,
  TOWER_UPGRADES,
  towerAvailablePoints,
  towerUpgradeCost,
  type TowerBestRecord,
  type TowerProgress,
} from '@entities/tower';

/** 塔管理員視窗：樓層進度、強化、重置、本機最佳紀錄與本機重播清單。 */
@Component({
  selector: 'towerkeeper',
  imports: [DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="towerkeeper">
      <header class="tk-head">
        <h2>無盡之塔</h2>
        <span class="tk-best">最佳樓層 {{ progress().best }} · 可用塔點 {{ availablePoints() }}</span>
      </header>

      <section class="tk-body">
        <div class="tk-upgrades">
          @for (item of upgrades; track item.id) {
            <button
              type="button"
              class="tk-upgrade"
              [disabled]="(progress().ups[item.id] ?? 0) >= item.maximum"
              (click)="requestUpgrade.emit(item.id)"
            >
              <img [src]="item.icon" alt="" />
              <span>{{ item.nameKey }}</span>
              <b>{{ progress().ups[item.id] ?? 0 }}/{{ item.maximum }}</b>
              <small>{{ upgradeCost(item.id) }} 點</small>
            </button>
          }
        </div>

        <div class="tk-curses">
          <h3>詛咒</h3>
          @for (curse of curses; track curse.id) {
            <label class="tk-curse">
              <input type="checkbox" (change)="toggleCurse.emit(curse.id)" />
              <span>{{ curse.name }}</span>
            </label>
          }
        </div>

        <div class="tk-best">
          <h3>本機最佳紀錄</h3>
          @if (bestRecord(); as record) {
            <p>樓層 {{ record.floor }} · 分數 {{ record.score }} · {{ record.clearedAt | date: 'short' }}</p>
          } @else {
            <p>尚無紀錄</p>
          }
        </div>

        <div class="tk-replays">
          <h3>本機重播</h3>
          @if (replays().length) {
            @for (entry of replays(); track entry.id) {
              <button type="button" class="tk-replay" (click)="replay.emit(entry.id)">重播 {{ entry.floor }} 樓 · {{ entry.score }} 分</button>
            }
          } @else {
            <p>尚無本機重播</p>
          }
        </div>
      </section>

      <footer class="tk-foot">
        <button type="button" class="tk-reset" [disabled]="kafra() < 500" (click)="reset.emit()">
          重置強化（500 卡普拉，現有 {{ kafra() }}）
        </button>
        <button type="button" class="tk-close" (click)="close.emit()">關閉</button>
      </footer>
    </div>
  `,
  styles: [
    `
      .towerkeeper { display: flex; flex-direction: column; gap: 8px; }
      .tk-head { display: flex; align-items: baseline; gap: 12px; }
      .tk-body { display: flex; flex-direction: column; gap: 12px; }
      .tk-upgrades { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 6px; }
      .tk-upgrade { display: flex; flex-direction: column; gap: 2px; align-items: flex-start; }
      .tk-upgrade img { width: 32px; height: 32px; image-rendering: pixelated; }
      .tk-foot { display: flex; gap: 8px; justify-content: flex-end; }
    `,
  ],
})
export class TowerkeeperComponent {
  readonly progress = input.required<TowerProgress>();
  readonly kafra = input.required<number>();
  readonly bestRecord = input<TowerBestRecord | undefined>(undefined);
  readonly replays = input<readonly { id: string; floor: number; score: number }[]>([]);

  @Output() requestUpgrade = new EventEmitter<string>();
  @Output() reset = new EventEmitter<void>();
  @Output() close = new EventEmitter<void>();
  @Output() replay = new EventEmitter<string>();
  @Output() toggleCurse = new EventEmitter<string>();

  readonly upgrades = TOWER_UPGRADES;
  readonly curses = TOWER_CURSES;

  protected readonly availablePoints = computed(() => towerAvailablePoints(this.progress()));

  protected upgradeCost(id: string): number {
    return towerUpgradeCost(id, this.progress().ups[id] ?? 0) ?? 0;
  }
}
