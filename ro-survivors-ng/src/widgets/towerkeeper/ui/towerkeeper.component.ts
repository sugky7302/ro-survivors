import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Output, computed, input } from '@angular/core';
import { TranslatePipe } from '@shared/lib/i18n';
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
  imports: [DatePipe, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="towerkeeper">
      <header class="tk-head">
        <h2>{{ 'Guardián de la Torre' | translate }}</h2>
        <span class="tk-best">{{ 'Mejor piso' | translate }} {{ progress().best }} · {{ 'Puntos de la torre' | translate }} {{ availablePoints() }}</span>
      </header>

      <section class="tk-body">
        <h3>{{ 'Mejoras de la torre' | translate }}</h3>
        <div class="tk-upgrades">
          @for (item of upgrades; track item.id) {
            <button
              type="button"
              class="tk-upgrade"
              [disabled]="(progress().ups[item.id] ?? 0) >= item.maximum"
              (click)="requestUpgrade.emit(item.id)"
            >
              <img [src]="item.icon" alt="" />
              <span>{{ item.nameKey | translate }}</span>
              <b>{{ progress().ups[item.id] ?? 0 }}/{{ item.maximum }}</b>
              <small>{{ upgradeCost(item.id) }} {{ 'Puntos de la torre' | translate }}</small>
            </button>
          }
        </div>

        <div class="tk-curses">
          <h3>{{ 'Maldiciones de la torre' | translate }}</h3>
          @for (curse of curses; track curse.id) {
            <label class="tk-curse">
              <input type="checkbox" (change)="toggleCurse.emit(curse.id)" />
              <span>{{ curse.name | translate }}</span>
            </label>
          }
        </div>

        <div class="tk-best">
          <h3>{{ 'Mejor puntuación' | translate }}</h3>
          @if (bestRecord(); as record) {
            <p>{{ 'Piso' | translate }} {{ record.floor }} · {{ 'Puntuación' | translate }} {{ record.score }} · {{ record.clearedAt | date: 'short' }}</p>
          } @else {
            <p>{{ 'Sin récords' | translate }}</p>
          }
        </div>

        <div class="tk-replays">
          <h3>{{ 'Repeticiones locales' | translate }}</h3>
          @if (replays().length) {
            @for (item of replays(); track item.id) {
              <button type="button" class="tk-replay" (click)="replay.emit(item.id)">{{ 'Repetición local' | translate }} {{ item.floor }} {{ 'Piso' | translate }} · {{ item.score }} {{ 'Puntuación' | translate }}</button>
            }
          } @else {
            <p>{{ 'Sin repeticiones locales' | translate }}</p>
          }
        </div>
      </section>

      <footer class="tk-foot">
        <button type="button" class="tk-reset" [disabled]="kafra() < 500" (click)="reset.emit()">
          {{ 'Reiniciar' | translate }} (500 Kafra, {{ kafra() }})
        </button>
        <button type="button" class="tk-close" (click)="close.emit()">{{ 'Cerrar' | translate }}</button>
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
