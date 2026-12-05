import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  Output,
  computed,
  effect,
  input,
  signal,
} from '@angular/core';
import { TranslatePipe } from '@shared/lib/i18n';
import { RoButtonDirective, RoWindowComponent } from '@shared/ui';
import {
  TOWER_UPGRADES,
  towerAvailablePoints,
  towerUpgradeCost,
  type TowerBestRecord,
  type TowerProgress,
} from '@entities/tower';

/** 塔管理員視窗：進塔資格、樓層選擇、20 項永久強化、500 卡普拉重置、本機最佳紀錄與本機重播清單。 */
@Component({
  selector: 'towerkeeper',
  imports: [DatePipe, RoWindowComponent, RoButtonDirective, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ro-window
      class="tower-window"
      [windowTitle]="'Guardián de la Torre' | translate"
      [closable]="true"
      [closeLabel]="'Cerrar' | translate"
      (closed)="close.emit()"
    >
      <div class="towerkeeper">
        <header class="tk-head">
          <span class="tk-badge">
            {{ 'Mejor piso' | translate }}: <b>{{ progress().best }}</b>
          </span>
          <span class="tk-badge">
            {{ 'Puntos de la torre' | translate }}: <b>{{ availablePoints() }}</b>
          </span>
        </header>

        <section class="tk-entry">
          @if (!eligible()) {
            <p class="tk-locked">{{ 'Solo los personajes con 2nd job pueden entrar en la torre.' | translate }}</p>
          } @else if (maxFloor() <= 0) {
            <p class="tk-locked">{{ 'Pisos de la torre' | translate }}: 0</p>
          } @else {
            <div class="tk-floor-row">
              <label class="tk-floor-select">
                <span>{{ 'Piso' | translate }}</span>
                <input
                  type="number"
                  min="1"
                  [max]="maxFloor()"
                  [value]="selectedFloor()"
                  (input)="onFloorInput($event)"
                />
                <small>/ {{ maxFloor() }}</small>
              </label>
              <button
                type="button"
                roButton
                variant="primary"
                class="tk-enter"
                (click)="enterTower.emit(selectedFloor())"
              >
                {{ 'Jugar el piso {n}' | translate: { n: selectedFloor() } }}
              </button>
            </div>
          }
        </section>

        <section class="tk-body">
          <h3>{{ 'Mejoras de la torre' | translate }}</h3>
          <div class="tk-upgrades">
            @for (item of upgrades; track item.id) {
              <button
                type="button"
                class="tk-upgrade"
                [disabled]="!canBuyUpgrade(item.id, item.maximum)"
                (click)="requestUpgrade.emit(item.id)"
              >
                <span>{{ item.nameKey | translate }}</span>
                <b>{{ progress().ups[item.id] ?? 0 }}/{{ item.maximum }}</b>
                <small>{{ upgradeCost(item.id) }} {{ 'Puntos de la torre' | translate }}</small>
              </button>
            }
          </div>

          <div class="tk-best">
            <h3>{{ 'Mejor puntuación' | translate }}</h3>
            @if (bestRecord(); as record) {
              <p>
                {{ 'Piso' | translate }} {{ record.floor }} ·
                {{ 'Puntuación' | translate }} {{ record.score }} ·
                {{ record.clearedAt | date: 'short' }}
              </p>
            } @else {
              <p class="muted">{{ 'Sin récords' | translate }}</p>
            }
          </div>

          <div class="tk-replays">
            <h3>{{ 'Repeticiones locales' | translate }}</h3>
            @if (replays().length) {
              <div class="tk-replay-list">
                @for (item of replays(); track item.id) {
                  <button type="button" roButton size="small" class="tk-replay" (click)="replay.emit(item.id)">
                    {{ 'Repetición local' | translate }} · {{ 'Piso {n}' | translate: { n: item.floor } }} · {{ 'Puntuación' | translate }} {{ item.score }}
                  </button>
                }
              </div>
            } @else {
              <p class="muted">{{ 'Sin repeticiones locales' | translate }}</p>
            }
          </div>
        </section>
      </div>

      <div roWindowFooter class="btn-row pad tk-foot">
        <button
          type="button"
          roButton
          class="tk-reset"
          [disabled]="kafra() < 500 || progress().spent <= 0"
          (click)="reset.emit()"
        >
          {{ 'Reiniciar' | translate }} (500 Kafra, {{ kafra() }})
        </button>
        <span class="spacer"></span>
        <button type="button" roButton class="tk-close" (click)="close.emit()">
          {{ 'Cerrar' | translate }}
        </button>
      </div>
    </ro-window>
  `,
  styles: [
    `
      .tower-window { width: min(760px, calc(100vw - 24px)); max-height: calc(100dvh - 32px); }
      .towerkeeper { display: flex; flex-direction: column; gap: 10px; }
      .tk-head { display: flex; flex-wrap: wrap; gap: 8px; }
      .tk-badge { padding: 4px 10px; border-radius: 999px; background: var(--ro-panel); border: 1px solid var(--ro-line); font-size: var(--fs-xs); }
      .tk-entry { padding: 10px; border-radius: 10px; background: #f3f7ff; border: 1px solid var(--ro-line); }
      .tk-locked { margin: 0; color: var(--ro-muted); font-size: var(--fs-xs); }
      .tk-floor-row { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; }
      .tk-floor-select { display: inline-flex; align-items: center; gap: 6px; font-size: var(--fs-xs); font-weight: 700; }
      .tk-floor-select input { width: 68px; padding: 4px 6px; border-radius: 6px; border: 1px solid var(--ro-line); }
      .tk-body { display: flex; flex-direction: column; gap: 12px; max-height: 46vh; overflow-y: auto; }
      .tk-body h3 { margin: 0; font-size: var(--fs-sm); }
      .tk-upgrades { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 6px; }
      .tk-upgrade { display: flex; flex-direction: column; gap: 2px; align-items: flex-start; padding: 6px 8px; border-radius: 8px; border: 1px solid var(--ro-line); background: #fff; cursor: pointer; font-size: var(--fs-xs); text-align: left; }
      .tk-upgrade:disabled { opacity: 0.5; cursor: not-allowed; }
      .tk-replay-list { display: flex; flex-wrap: wrap; gap: 6px; }
      .tk-foot { align-items: center; }
      .muted { margin: 0; color: var(--ro-muted); font-size: var(--fs-xs); }
    `,
  ],
})
export class TowerkeeperComponent {
  readonly progress = input.required<TowerProgress>();
  readonly kafra = input.required<number>();
  readonly eligible = input<boolean>(true);
  readonly maxFloor = input<number>(10);
  readonly bestRecord = input<TowerBestRecord | undefined>(undefined);
  readonly replays = input<readonly { id: string; floor: number; score: number }[]>([]);

  @Output() enterTower = new EventEmitter<number>();
  @Output() requestUpgrade = new EventEmitter<string>();
  @Output() reset = new EventEmitter<void>();
  @Output() close = new EventEmitter<void>();
  @Output() replay = new EventEmitter<string>();

  readonly upgrades = TOWER_UPGRADES;
  readonly selectedFloor = signal(1);

  protected readonly availablePoints = computed(() => towerAvailablePoints(this.progress()));

  constructor() {
    effect(() => {
      const cap = Math.max(1, this.maxFloor());
      const preferred = Math.min(cap, Math.max(1, this.progress().reached));
      this.selectedFloor.set(preferred);
    });
  }

  protected onFloorInput(event: Event): void {
    const raw = Number((event.target as HTMLInputElement | null)?.value);
    if (!Number.isFinite(raw)) return;
    const cap = Math.max(1, this.maxFloor());
    this.selectedFloor.set(Math.max(1, Math.min(cap, Math.trunc(raw))));
  }

  protected upgradeCost(id: string): number {
    return towerUpgradeCost(id, this.progress().ups[id] ?? 0) ?? 0;
  }

  protected canBuyUpgrade(id: string, maximum: number): boolean {
    const rank = this.progress().ups[id] ?? 0;
    if (rank >= maximum) return false;
    const cost = towerUpgradeCost(id, rank);
    return cost !== undefined && cost <= this.availablePoints();
  }
}
