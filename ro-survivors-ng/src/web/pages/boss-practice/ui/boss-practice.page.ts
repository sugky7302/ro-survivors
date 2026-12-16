import { ChangeDetectionStrategy, Component, HostListener, ViewChild, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BattlePhase, type BattleState } from '@game';
import {
  practiceBoss, resolveBossPracticeResult, type BossPracticeCapture, type BossPracticeResult,
} from '@game/stages';
import { BattleSessionHost, BossPracticeStore, battlePortraitUrl, pageDamageNumberOptions } from '@web/adapters/battle';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';
import { ArenaPanelClock, buildHudView, buildStatView } from '@web/ui/arena-panels';
import { BattleHudComponent, type BattleHudView } from '@web/ui/battle-hud';
import { BattleStatWindowComponent, type BattleStatWindowView } from '@web/ui/battle-stat-window';
import { DpsMeterComponent, type DpsView } from '@web/ui/dps-meter';
import { BattleArenaCanvasComponent } from '@web/ui/game-canvas';

/**
 * 首領練習。從首領登場當下的快照開局，沿用當時的技能、天賦、裝備與戰場條件。
 * 全程不寫存檔、不結算、不發獎勵，離開即捨棄。
 */
@Component({
  selector: 'ro-boss-practice-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [BattleSessionHost],
  imports: [RouterLink, TranslatePipe, BattleArenaCanvasComponent, BattleHudComponent, BattleStatWindowComponent, DpsMeterComponent],
  templateUrl: './boss-practice.page.html',
  styleUrl: './boss-practice.page.scss',
})
export class BossPracticePage {
  @ViewChild(BattleArenaCanvasComponent) private canvasHost?: BattleArenaCanvasComponent;
  @ViewChild(BattleHudComponent) private hud?: BattleHudComponent;
  protected readonly host = inject(BattleSessionHost);
  private readonly translate = inject(TranslateService);
  private readonly panelClock = new ArenaPanelClock();
  protected readonly capture: BossPracticeCapture | null = inject(BossPracticeStore).capture();
  protected readonly hudView = signal<BattleHudView | null>(null);
  protected readonly dpsView = signal<DpsView>({ entries: [], totalDamage: 0 });
  protected readonly statView = signal<BattleStatWindowView | null>(null);
  protected readonly showDps = signal(true);
  protected readonly paused = signal(false);
  protected readonly loadError = signal('');
  protected readonly result = signal<BossPracticeResult | null>(null);
  protected readonly attempt = signal(1);
  /** 首領血量百分比，供 HUD 旁的結果條使用。 */
  protected readonly remainingPercent = computed(() => Math.round((this.result()?.bossHpRatio ?? 0) * 1000) / 10);
  /** 首領顯示名稱。快照只存名稱鍵。 */
  protected readonly bossLabel = this.capture ? this.translate.translate(this.capture.bossName) : '';
  private lastRatio = 1;
  private portraitUrl = '';

  /** 掛載第一次練習。沒有快照時只顯示說明。 */
  async ngAfterViewInit(): Promise<void> {
    await this.begin();
  }

  /** 以快照建立新的練習局。重打時沿用同一份快照，因此條件完全相同。 */
  private async begin(): Promise<void> {
    const { capture } = this;
    if (!capture || !this.canvasHost) return;
    this.result.set(null);
    this.lastRatio = 1;
    this.statView.set(null);
    this.hudView.set(null);
    this.paused.set(false);
    const arena = this.host.createSession(this.canvasHost.elements(), {
      config: capture.config, snapshot: capture.snapshot, debugEvents: false, damageNumbers: pageDamageNumberOptions,
    }, {
      readOverlays: () => ({ reward: false, dropReveal: false, compactDrops: true, options: false, picker: false }),
      requestPause: () => this.statView() ? this.toggleStats() : this.togglePause(),
      onHide: () => { if (!this.paused() && !this.result()) this.togglePause(); },
      onPaint: state => {
        this.hud?.paintCooldowns(state.player.skills);
        this.refresh(state);
      },
      onState: () => {},
      onStory: () => {},
      waitForStoryReward: () => false,
      onBattleEvents: () => {},
      onPresentationEvents: () => {},
      // 練習不寫存檔。
      onCheckpoint: () => {},
      onAppearance: async (manifest, character, parts) => {
        const url = await battlePortraitUrl(manifest, character.look, parts);
        if (this.host.session() === arena) this.portraitUrl = url;
      },
      prepareTranslations: () => this.translate.preloadDomains(['talent', 'job', 'stage', 'festival', 'chat', 'attribute', 'npc', 'wiki']),
    });
    try {
      await arena.mount();
      if (this.host.session() !== arena || !arena.visible() || !arena.simulator) return;
      // 練習沒有選卡與寶箱視窗，一律自動處理，避免卡在畫面外。
      arena.simulator.setAutoSelectSkills(true);
      arena.state = arena.simulator.setAutoSelectChests(true);
      this.refresh(arena.state, true);
    } catch {
      if (this.host.session() !== arena) return;
      this.host.unmount({ releaseContext: true });
      this.loadError.set('training.errors.loadFailed');
    }
  }

  /** 更新面板，並在結算時整理練習結果。 */
  private refresh(state: BattleState | null, immediate = false, statsOpen = !!this.statView()): void {
    const arena = this.host.session();
    const { capture } = this;
    if (!state || !arena || !capture) return;
    const boss = practiceBoss(state, capture);
    if (boss) this.lastRatio = boss.hp / boss.maxHp;
    if (state.summary && !this.result()) this.result.set(resolveBossPracticeResult(state, capture, this.lastRatio) ?? null);
    const sample = this.panelClock.sample(state, immediate, statsOpen, this.showDps(), this.dpsView().elapsedSec);
    if (!sample) return;
    const context = {
      state, simulator: arena.simulator, manifest: arena.manifest, baseInitConfig: arena.baseInitConfig,
      stageId: capture.stageId, translate: this.translate, label: this.translate.translate.bind(this.translate),
      mapId: arena.mapId, scene: arena.scene, story: arena.story, statsOpen, showDps: this.showDps(),
      portraitUrl: this.portraitUrl, zenyIconUrl: arena.zenyIconUrl, minimapUrl: arena.minimapUrl,
    };
    this.hudView.set(buildHudView(context, state));
    if (sample.dps) this.dpsView.set(sample.dps);
    if (!statsOpen) this.statView.set(null);
    else if (sample.stats || immediate) this.statView.set(buildStatView(context));
    this.paused.set(state.phase === BattlePhase.Paused);
  }

  /** 從同一份快照再打一次。 */
  protected async retry(): Promise<void> {
    this.attempt.update(count => count + 1);
    await this.begin();
  }

  /** 暫停或繼續目前練習。 */
  protected togglePause(): void {
    const arena = this.host.session();
    if (!arena?.simulator || !arena.visible() || this.result()) return;
    arena.clearMovement();
    arena.state = arena.simulator.setPaused(!this.paused());
    this.refresh(arena.state, true);
  }

  /** 切換能力值明細。 */
  protected toggleStats(): void {
    this.refresh(this.host.session()?.state ?? null, true, !this.statView());
  }

  /** 切換傷害統計。 */
  protected toggleDps(): void {
    this.showDps.update(open => !open);
    this.refresh(this.host.session()?.state ?? null, true);
  }

  @HostListener('window:keydown', ['$event'])
  protected onKey(event: KeyboardEvent): void {
    if (event.repeat || event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.key.toLowerCase() === 'c') this.toggleStats();
    if (event.key.toLowerCase() === 'k') this.toggleDps();
  }

  /** 以分秒顯示練習時間。 */
  protected clock(seconds: number): string {
    const total = Math.round(seconds);
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
  }
}
