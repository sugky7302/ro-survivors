/**
 * 無盡之塔本機重播檢視器控制列（#demo-bar，AD-8：只播放本機紀錄）。
 * 來源對齊：build/main-B5fPZH1M.js (`id="demo-bar"`, `s9=[0.5,1,2,4,8,16]`, `demo-build-btn`, `demo-build`)。
 */
import { KeyValuePipe } from '@angular/common';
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
import { formatLocale, TranslateService, TranslatePipe } from '@web/adapters/locale';
import { RoButtonDirective } from '@web/ui/controls';

/** 以本機重播紀錄呈現播放進度及角色配置，透過事件請求跳轉。 */
@Component({
  selector: 'battle-demo-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [KeyValuePipe, RoButtonDirective, TranslatePipe],
  templateUrl: './demo-bar.component.html',
  styleUrl: './demo-bar.component.css',
})
export class DemoBarComponent {
  private readonly translate = inject(TranslateService);

  /** 天賦名稱沿用 K4 的領域 key。只在開啟重播時載入。 */
  constructor() {
    void this.translate.preloadDomains(['talent', 'job', 'tower']);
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
  protected readonly scrubTick = signal<number | null>(null);

  private readonly tickRate = computed(() => this.replay().tickRate ?? 30);
  private readonly stepSec = computed(() => 1 / this.tickRate());
  protected readonly trackTick = computed(() => this.scrubTick() ?? this.tick());
  readonly currentClock = computed(() => formatReplayClock(this.trackTick(), this.stepSec()));
  readonly totalClock = computed(() => formatReplayClock(this.totalTicks(), this.stepSec()));
  protected readonly startedAt = computed(() => {
    const date = new Date(this.replay().startedAt);
    if (!this.replay().startedAt || !Number.isFinite(date.getTime())) return '—';
    return date.toLocaleString(formatLocale(this.translate.locale(), 'interface'), { dateStyle: 'short', timeStyle: 'short' });
  });
  readonly progressPct = computed(() => {
    const total = this.totalTicks();
    if (total <= 0) return 0;
    return Math.min(100, Math.max(0, (this.trackTick() / total) * 100));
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
    if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target instanceof HTMLElement &&
        event.target.closest('input, select, textarea, button, a, summary, dialog[open], [contenteditable], [role="button"]')) return;
    if (event.key === ' ') {
      if (event.repeat) return;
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

  /** 拖曳期間只更新時間預覽，放開後才重新模擬至指定步數。 */
  protected commitSeek(tick: number): void {
    this.seek.emit(tick);
    this.scrubTick.set(null);
  }

  /** 從時間軸目前顯示的值前後定位一秒，保留 Home 與 End 的原生行為。 */
  protected onTrackKey(event: KeyboardEvent, track: HTMLInputElement): void {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const key = event.key;
    if (key !== 'ArrowLeft' && key !== 'ArrowRight' && key !== 'ArrowUp' && key !== 'ArrowDown') return;
    event.preventDefault();
    const direction = key === 'ArrowLeft' || key === 'ArrowDown' ? -1 : 1;
    const tick = Math.max(0, Math.min(this.totalTicks(), track.valueAsNumber + direction * this.tickRate()));
    track.valueAsNumber = tick;
    this.commitSeek(tick);
  }

  /** 只接受重播已支援的倍速。 */
  protected setSpeed(value: string): void {
    const speed = this.speeds.find(item => item === Number(value));
    if (speed !== undefined) this.speedChange.emit(speed);
  }
}
