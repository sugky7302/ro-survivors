/**
 * 無盡之塔本機重播檢視器控制列（#demo-bar，AD-8：只播放本機紀錄）。
 * 來源對齊：build/main-B5fPZH1M.js (`id="demo-bar"`, `s9=[0.5,1,2,4,8,16]`, `demo-build-btn`, `demo-build`)。
 */
import { DatePipe, KeyValuePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import {
  TOWER_DEMO_SPEEDS,
  formatReplayClock,
  type LocalTowerReplay,
  type TowerDemoSpeed,
} from '@entities/tower';
import { TranslatePipe } from '@shared/lib/i18n';

@Component({
  selector: 'battle-demo-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, KeyValuePipe, TranslatePipe],
  template: `
    <div id="demo-bar" class="demo-bar">
      <div class="demo-info">
        <b>{{ 'Demo' | translate }} #{{ replay().id }}</b>
        <span>
          {{ replay().characterName }} · {{ replay().promotion ?? replay().job }}
        </span>
        <span class="muted">
          {{ replay().startedAt | date: 'short' }} ·
          {{ 'Piso' | translate }} {{ replay().floorReached }} ·
          {{ 'Puntuación' | translate }} {{ replay().score }}
        </span>
      </div>

      <div class="demo-ctrl">
        <button
          type="button"
          class="demo-play"
          [title]="'Reproducir o pausar (Espacio)' | translate"
          (click)="togglePlay.emit()"
        >
          {{ playing() ? '⏸' : '▶' }}
        </button>
        <span class="demo-time">{{ currentClock() }} / {{ totalClock() }}</span>
        <div
          class="demo-track"
          [title]="'Ir a este momento' | translate"
          (click)="onTrackClick($event)"
        >
          <i [style.width.%]="progressPct()"></i>
        </div>
        <span class="demo-speeds">
          @for (spd of speeds; track spd) {
            <button
              type="button"
              [class.on]="speed() === spd"
              [attr.data-speed]="spd"
              (click)="speedChange.emit(spd)"
            >
              ×{{ spd }}
            </button>
          }
        </span>
        <button
          type="button"
          class="demo-build-btn"
          [class.on]="showBuild()"
          [title]="'Equipo, stats, talentos y skills con los que entró' | translate"
          (click)="showBuild.set(!showBuild())"
        >
          {{ 'Build' | translate }}
        </button>
        <button type="button" class="demo-exit" (click)="exit.emit()">
          {{ 'Volver a Prontera' | translate }}
        </button>
      </div>

      @if (showBuild()) {
        <div class="demo-build">
          <div class="db-sec">
            <b>{{ replay().characterName }}</b>
            <span>Lv {{ replay().build.level }} · Job Lv {{ replay().build.jobLevel }}</span>
          </div>
          <div class="db-sec">
            @for (stat of replay().build.stats | keyvalue; track stat.key) {
              <span class="db-chip">{{ stat.key.toUpperCase() }} {{ stat.value }}</span>
            }
          </div>
          @if (replay().build.skills.length > 0) {
            <div class="db-sec">
              @for (sk of replay().build.skills; track sk) {
                <span class="db-chip">{{ sk }}</span>
              }
            </div>
          }
          @if ((replay().build.towerUps | keyvalue).length > 0) {
            <div class="db-sec">
              @for (up of replay().build.towerUps | keyvalue; track up.key) {
                <span class="db-chip">{{ up.key }} +{{ up.value }}</span>
              }
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: `
    .demo-bar {
      position: absolute;
      left: 50%;
      bottom: 12px;
      transform: translateX(-50%);
      z-index: 60;
      width: min(860px, calc(100vw - 24px));
      padding: 10px 14px;
      border-radius: 12px;
      background: rgba(18, 22, 42, 0.92);
      border: 1px solid rgba(130, 160, 220, 0.55);
      color: #eef3ff;
      display: flex;
      flex-direction: column;
      gap: 8px;
      font-size: var(--fs-xs, 12px);
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
    }

    .demo-info {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 8px;
    }

    .muted {
      color: #aebce0;
    }

    .demo-ctrl {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
    }

    .demo-ctrl button {
      background: rgba(255, 255, 255, 0.12);
      color: #fff;
      border: 1px solid rgba(180, 200, 240, 0.35);
      border-radius: 6px;
      padding: 4px 8px;
      cursor: pointer;
      font-weight: 700;
    }

    .demo-ctrl button.on {
      background: #4e78e6;
      border-color: #9ab9ff;
    }

    .demo-time {
      font-variant-numeric: tabular-nums;
      min-width: 82px;
    }

    .demo-track {
      flex: 1;
      min-width: 120px;
      height: 10px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.18);
      overflow: hidden;
      cursor: pointer;
    }

    .demo-track i {
      display: block;
      height: 100%;
      background: linear-gradient(90deg, #6ea6ff, #ffd06b);
    }

    .demo-speeds {
      display: inline-flex;
      gap: 4px;
    }

    .demo-build {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding-top: 6px;
      border-top: 1px solid rgba(255, 255, 255, 0.15);
    }

    .db-sec {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      align-items: center;
    }

    .db-chip {
      padding: 2px 7px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.12);
      border: 1px solid rgba(255, 255, 255, 0.22);
    }
  `,
})
export class DemoBarComponent {
  readonly replay = input.required<LocalTowerReplay>();
  readonly tick = input.required<number>();
  readonly totalTicks = input.required<number>();
  readonly playing = input.required<boolean>();
  readonly speed = input.required<TowerDemoSpeed>();

  readonly togglePlay = output<void>();
  readonly seek = output<number>();
  readonly speedChange = output<TowerDemoSpeed>();
  readonly exit = output<void>();

  readonly showBuild = signal(false);
  readonly speeds = TOWER_DEMO_SPEEDS;

  readonly currentClock = computed(() => formatReplayClock(this.tick()));
  readonly totalClock = computed(() => formatReplayClock(this.totalTicks()));
  readonly progressPct = computed(() => {
    const total = this.totalTicks();
    if (total <= 0) return 0;
    return Math.min(100, Math.max(0, (this.tick() / total) * 100));
  });

  @HostListener('window:keydown', ['$event'])
  protected onKey(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    if (target?.tagName === 'INPUT' || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === ' ') {
      event.preventDefault();
      this.togglePlay.emit();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.seek.emit(Math.min(this.totalTicks(), this.tick() + Math.round(300 * this.speed())));
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.seek.emit(Math.max(0, this.tick() - Math.round(300 * this.speed())));
    }
  }

  protected onTrackClick(event: MouseEvent): void {
    const el = event.currentTarget as HTMLElement | null;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    this.seek.emit(Math.round(ratio * this.totalTicks()));
  }
}
