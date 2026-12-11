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
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { getJob, type JobId } from '@entities/job';
import { TALENT_CATALOG, talentNameKey } from '@entities/talent';
import {
  TOWER_DEMO_SPEEDS,
  formatReplayClock,
  towerUpgradeDefinition,
  type LocalTowerReplay,
  type TowerDemoSpeed,
} from '@entities/tower';
import { TranslateService, TranslatePipe } from '@shared/lib/i18n';
import { getActiveSkillSpec } from '@widgets/battle-arena';

@Component({
  selector: 'battle-demo-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, KeyValuePipe, TranslatePipe],
  template: `
    <div id="demo-bar" class="demo-bar">
      <div class="demo-info">
        <b>{{ 'battle.replay.demo' | translate }} #{{ replay().id }}</b>
        <span>
          {{ replay().characterName }} · {{ jobNameKey() | translate }}
        </span>
        <span class="muted">
          {{ replay().startedAt | date: 'short' }} ·
          {{ 'battle.replay.floor' | translate }} {{ replay().floorReached }} ·
          {{ 'battle.ui.score' | translate }} {{ replay().score }}
        </span>
      </div>

      <div class="demo-ctrl">
        <button
          type="button"
          class="demo-play"
          [title]="'battle.replay.playOrPauseSpace' | translate"
          (click)="togglePlay.emit()"
        >
          {{ playing() ? '⏸' : '▶' }}
        </button>
        <span class="demo-time">{{ currentClock() }} / {{ totalClock() }}</span>
        <div
          class="demo-track"
          [title]="'battle.replay.goToThisMoment' | translate"
          data-ui-click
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
          [title]="'battle.replay.gearStatsTalentsAndSkillsItEnteredWith' | translate"
          (click)="showBuild.set(!showBuild())"
        >
          {{ 'battle.replay.build' | translate }}
        </button>
        <button type="button" class="demo-exit" (click)="exit.emit()">
          {{ 'battle.returnToTown' | translate }}
        </button>
      </div>

      @if (showBuild()) {
        <div class="demo-build">
          <div class="db-sec db-head">
            <b>{{ replay().characterName }}</b>
            <span>
              {{ jobNameKey() | translate }} ·
              {{ 'skill.picker.level' | translate: { n: replay().build.level } }} ·
              {{ 'battle.replay.jobN' | translate: { n: replay().build.jobLevel } }}
            </span>
          </div>
          <div class="db-sec">
            <h4>{{ 'battle.replay.stats' | translate }}</h4>
            @for (stat of replay().build.stats | keyvalue; track stat.key) {
              <span class="db-chip">{{ stat.key.toUpperCase() }} {{ stat.value }}</span>
            }
          </div>
          @if (talentEntries().length > 0) {
            <div class="db-sec">
              <h4>{{ 'battle.replay.talents' | translate }}</h4>
              @for (tal of talentEntries(); track tal.id) {
                <span class="db-chip">
                  {{ tal.nameKey | translate }} <b>{{ tal.rank }}/{{ tal.maxRank }}</b>
                </span>
              }
            </div>
          }
          @if (skillEntries().length > 0) {
            <div class="db-sec">
              <h4>{{ 'battle.replay.towerSkills' | translate }}</h4>
              @for (sk of skillEntries(); track sk.id) {
                <span class="db-chip">{{ sk.nameKey | translate }}</span>
              }
            </div>
          }
          @if (towerUpgradeEntries().length > 0) {
            <div class="db-sec">
              <h4>{{ 'battle.replay.towerUpgrades' | translate }}</h4>
              @for (up of towerUpgradeEntries(); track up.id) {
                <span class="db-chip">{{ up.nameKey | translate }} <b>{{ up.rank }}</b></span>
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
      background: light-dark(rgba(255, 255, 255, 0.12), color-mix(in srgb, var(--ro-surface) 12%, transparent));
      color: #fff;
      border: 1px solid light-dark(rgba(180, 200, 240, 0.35), color-mix(in srgb, var(--ro-border) 35%, transparent));
      border-radius: 6px;
      padding: 4px 8px;
      cursor: pointer;
      font-weight: 700;
    }

    .demo-ctrl button.on {
      background: #4e78e6;
      border-color: light-dark(#9ab9ff, var(--ro-border));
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
      background: light-dark(rgba(255, 255, 255, 0.18), color-mix(in srgb, var(--ro-surface) 18%, transparent));
      overflow: hidden;
      cursor: pointer;
    }

    .demo-track i {
      display: block;
      height: 100%;
      background: linear-gradient(90deg, #6ea6ff, light-dark(#ffd06b, var(--ro-selected)));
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
      border-top: 1px solid light-dark(rgba(255, 255, 255, 0.15), color-mix(in srgb, var(--ro-line) 15%, transparent));
    }

    .db-sec {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      align-items: center;
    }

    .db-sec h4 {
      margin: 0 4px 0 0;
      font-size: 11px;
      color: #9fb4e8;
      font-weight: 800;
    }

    .db-chip {
      padding: 2px 7px;
      border-radius: 999px;
      background: light-dark(rgba(255, 255, 255, 0.12), color-mix(in srgb, var(--ro-surface) 12%, transparent));
      border: 1px solid light-dark(rgba(255, 255, 255, 0.22), color-mix(in srgb, var(--ro-line) 22%, transparent));
    }
  `,
})
export class DemoBarComponent {
  /** 天賦名稱沿用 K4 的領域 key。只在開啟重播時載入。 */
  constructor() {
    const translate = inject(TranslateService);
    void translate.preloadDomains(['talent', 'job', 'tower']);
  }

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

  private readonly stepSec = computed(() => 1 / (this.replay().tickRate ?? 30));
  readonly currentClock = computed(() => formatReplayClock(this.tick(), this.stepSec()));
  readonly totalClock = computed(() => formatReplayClock(this.totalTicks(), this.stepSec()));
  readonly progressPct = computed(() => {
    const total = this.totalTicks();
    if (total <= 0) return 0;
    return Math.min(100, Math.max(0, (this.tick() / total) * 100));
  });

  /** 依原作 `i9(a)` 解析轉職職業名、技能名、天賦名與塔強化翻譯鍵。 */
  readonly jobNameKey = computed(() => {
    const r = this.replay();
    const id = (r.promotion ?? r.job) as JobId;
    return getJob(id)?.nameKey ?? r.promotion ?? r.job;
  });

  readonly skillEntries = computed(() =>
    this.replay().build.skills.map((id) => ({
      id,
      nameKey: getActiveSkillSpec(id)?.name ?? id,
    })),
  );

  readonly towerUpgradeEntries = computed(() =>
    Object.entries(this.replay().build.towerUps)
      .filter(([, rank]) => rank > 0)
      .map(([id, rank]) => {
        const upgrade = towerUpgradeDefinition(id);
        return { id, nameKey: upgrade?.replayNameKey ?? upgrade?.nameKey ?? id, rank };
      }),
  );

  readonly talentEntries = computed(() =>
    Object.entries(this.replay().build.talents)
      .filter(([, rank]) => rank > 0)
      .map(([id, rank]) => {
        const node = TALENT_CATALOG[id];
        return {
          id,
          nameKey: node ? talentNameKey(node) : id,
          rank,
          maxRank: node?.maxRank ?? rank,
        };
      }),
  );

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
