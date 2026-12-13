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
import { getJob, type JobId } from '@game/jobs';
import { TALENT_CATALOG, talentNameKey } from '@game/skills';
import {
  TOWER_DEMO_SPEEDS, formatReplayClock, towerUpgradeDefinition, type LocalTowerReplay, type TowerDemoSpeed,
  getActiveSkillSpec,
} from '@game/stages';
import { TranslateService, TranslatePipe } from '@web/adapters/locale';

/** 以本機重播紀錄呈現播放進度及角色配置，透過事件請求跳轉。 */
@Component({
  selector: 'battle-demo-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, KeyValuePipe, TranslatePipe],
  templateUrl: './demo-bar.component.html',
  styleUrl: './demo-bar.component.css',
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

  /** 處理重播快捷鍵，保留文字輸入和系統組合鍵。 */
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

  /** 將進度條的點擊位置換算成有效的重播步數。 */
  protected onTrackClick(event: MouseEvent): void {
    const el = event.currentTarget as HTMLElement | null;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    this.seek.emit(Math.round(ratio * this.totalTicks()));
  }
}
