import { ChangeDetectionStrategy, Component, computed, DOCUMENT, ElementRef, HostListener, inject, signal, viewChild } from '@angular/core';
import { BattlePhase, type BattleState } from '@game';
import { createGallopTrial, GALLOP_TRIAL_DURATION_MS, GALLOP_TRIAL_SPAWN_CELL } from '@game/stages';
import { battlePortraitUrl, BattleSessionHost, pageDamageNumberOptions } from '@web/adapters/battle';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';
import { ArenaPanelClock, buildHudView, buildStatView, type HudContext } from '@web/ui/arena-panels';
import { BattleHudComponent, battleHudUiScale, resolveBattleHudLayout, type BattleHudDrawer, type BattleHudView } from '@web/ui/battle-hud';
import { BattleStatWindowComponent, type BattleStatWindowView } from '@web/ui/battle-stat-window';
import { DpsMeterComponent, type DpsView } from '@web/ui/dps-meter';
import { RoButtonDirective, RoWindowComponent } from '@web/ui/controls';
import { BattleArenaCanvasComponent } from '@web/ui/game-canvas';

/** 載入於開發版訓練場入口。場次僅接收合成資料，離開或重開時釋放所有遊戲資源。 */
@Component({
  selector: 'ro-gallop-trial',
  imports: [BattleArenaCanvasComponent, BattleHudComponent, BattleStatWindowComponent, DpsMeterComponent,
    RoButtonDirective, RoWindowComponent, TranslatePipe],
  providers: [BattleSessionHost],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './gallop-trial.component.html',
  styleUrl: './gallop-trial.component.scss',
})
export class GallopTrialComponent {
  private readonly host = inject(BattleSessionHost);
  private readonly translate = inject(TranslateService);
  private readonly document = inject(DOCUMENT);
  private readonly hud = viewChild(BattleHudComponent);
  private readonly panelClock = new ArenaPanelClock();
  private portraitUrl = '';
  private readonly canvas = viewChild.required(BattleArenaCanvasComponent);
  private readonly marker = viewChild.required<ElementRef<HTMLElement>>('marker');
  private readonly beam = viewChild.required<ElementRef<HTMLElement>>('beam');
  private trial?: ReturnType<typeof createGallopTrial>['gallopTrial'];
  private lastCastCount = 0;
  private lastStoppedCount = 0;
  private traceUntil = 0;
  private extinguishUntil = 0;
  protected readonly running = signal(false);
  protected readonly choosing = signal(false);
  protected readonly paused = signal(false);
  protected readonly visible = signal(false);
  protected readonly failed = signal(false);
  protected readonly durationMs = GALLOP_TRIAL_DURATION_MS;
  private readonly viewportWidth = signal(this.document.defaultView?.innerWidth ?? 0);
  protected readonly layout = signal(this.readLayout());
  protected readonly scale = computed(() => battleHudUiScale(this.layout(), this.viewportWidth()));
  protected readonly compact = computed(() => this.layout() !== 'desktop');
  protected readonly drawer = signal<BattleHudDrawer | null>(null);
  private readonly desktopStatsOpen = signal(false);
  private readonly desktopDpsOpen = signal(false);
  private readonly statsOpen = computed(() => this.compact() ? this.drawer() === 'stats' : this.desktopStatsOpen());
  protected readonly dpsOpen = computed(() => this.compact() ? this.drawer() === 'damage' : this.desktopDpsOpen());
  protected readonly hudView = signal<BattleHudView | null>(null);
  protected readonly statView = signal<BattleStatWindowView | null>(null);
  protected readonly dpsView = signal<DpsView>({ entries: [], totalDamage: 0 });
  protected readonly report = signal<ReturnType<NonNullable<typeof this.trial>['read']> | null>(null);

  /** 用同一組入場資料重開，上一局的時間、事件與結果一併捨棄。 */
  protected async start(enabled: boolean): Promise<void> {
    if (this.running()) return;
    this.reset();
    const config = createGallopTrial(enabled);
    this.trial = config.gallopTrial;
    this.running.set(true);
    const session = this.host.createSession(this.canvas().elements(), {
      config, seed: config.seed, spawnCell: GALLOP_TRIAL_SPAWN_CELL, debugEvents: false, damageNumbers: pageDamageNumberOptions,
    }, {
      readOverlays: () => ({ reward: false, dropReveal: false, compactDrops: true, options: false, picker: false }),
      requestPause: () => {
        if (!this.paused() && this.drawer()) this.closeDrawer();
        else if (!this.paused() && this.desktopStatsOpen()) this.toggleStats();
        else this.togglePause();
      },
      onHide: () => { if (!this.paused()) this.togglePause(); },
      onPaint: state => this.paint(state),
      onState: () => {},
      onStory: () => {},
      waitForStoryReward: () => false,
      onBattleEvents: () => {},
      onPresentationEvents: () => {},
      onCheckpoint: () => {},
      onAppearance: async (manifest, character, parts) => {
        const url = await battlePortraitUrl(manifest, character.look, parts);
        if (this.host.session() !== session) return;
        this.portraitUrl = url;
        this.refreshHud(session.state, true);
      },
      prepareTranslations: () => this.translate.preloadDomains(['stage']),
    });
    try {
      await session.mount();
      if (this.host.session() !== session) return;
      session.simulator?.setAutoSelectSkills(true);
      session.simulator?.setAutoSelectChests(true);
      this.visible.set(session.visible());
      this.refreshHud(session.state, true);
    } catch {
      if (this.host.session() !== session) return;
      this.reset();
      this.failed.set(true);
    }
  }

  /** 捨棄上一局並回到選擇。瀏覽器常駐的唯一資料是現有顯示與音量設定。 */
  protected reset(): void {
    this.host.unmount();
    this.trial = undefined;
    this.lastCastCount = this.lastStoppedCount = this.traceUntil = this.extinguishUntil = 0;
    this.running.set(false);
    this.visible.set(false);
    this.paused.set(false);
    this.choosing.set(false);
    this.failed.set(false);
    this.portraitUrl = '';
    this.hudView.set(null);
    this.statView.set(null);
    this.drawer.set(null);
    this.desktopStatsOpen.set(false);
    this.desktopDpsOpen.set(false);
    this.dpsView.set({ entries: [], totalDamage: 0 });
    this.report.set(null);
    this.marker().nativeElement.hidden = true;
    this.beam().nativeElement.hidden = true;
  }

  /** 暫停或恢復目前仍在遊玩的局。結束後只可重新選擇。 */
  protected togglePause(): void {
    const arena = this.host.session();
    if (!arena?.visible() || !arena.simulator || this.report()) return;
    const wasPaused = this.paused();
    arena.state = arena.simulator.setPaused(!wasPaused);
    this.paused.set(arena.state.phase === BattlePhase.Paused);
    this.refreshHud(arena.state, true);
  }

  /** 按下結束、死亡或到達時限時，把同一份單局統計留在畫面。 */
  protected finish(): void {
    const arena = this.host.session();
    if (!this.trial || !arena?.simulator || this.report()) return;
    arena.state = arena.simulator.setPaused(true);
    this.report.set(this.trial.read());
    this.marker().nativeElement.hidden = this.beam().nativeElement.hidden = true;
  }

  /** 讀取視窗實際尺寸，供共用 HUD 選擇手機、桌面或直長版。 */
  private readLayout() {
    const viewport = this.document.defaultView;
    return viewport ? resolveBattleHudLayout(viewport.innerWidth, viewport.innerHeight) : 'desktop';
  }

  /** 跨越桌面與緊湊版時關閉原版型的面板。 */
  @HostListener('window:resize')
  protected resize(): void {
    const next = this.readLayout();
    this.viewportWidth.set(this.document.defaultView?.innerWidth ?? 0);
    if ((next === 'desktop') !== !this.compact()) {
      this.drawer.set(null);
      this.desktopStatsOpen.set(false);
      this.desktopDpsOpen.set(false);
    }
    this.layout.set(next);
    this.refreshHud(this.host.session()?.state ?? null, true);
  }

  /** 緊湊版一次開啟一個抽屜，並以同一戰況立即更新。 */
  protected toggleDrawer(panel: BattleHudDrawer): void {
    this.drawer.set(this.drawer() === panel ? null : panel);
    this.refreshHud(this.host.session()?.state ?? null, true);
  }

  /** 關閉目前抽屜，讓操作回到戰場。 */
  protected closeDrawer(): void {
    const panel = this.drawer();
    if (panel) this.toggleDrawer(panel);
  }

  /** 接上正式戰鬥的 C 與 K 操作。暫停及結算視窗取得操作權時停用快捷鍵。 */
  @HostListener('window:keydown', ['$event'])
  protected onKeydown(event: KeyboardEvent): void {
    if (!this.visible() || this.paused() || this.report() || event.defaultPrevented ||
        event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === 'c' || key === 'k') {
      event.preventDefault();
      if (key === 'c') this.toggleStats();
      else this.toggleDps();
    }
  }

  /** 依版型開啟小地圖旁的本局傷害面板或抽屜。 */
  protected toggleDps(): void {
    if (this.compact()) {
      this.toggleDrawer('damage');
      return;
    }
    this.desktopDpsOpen.update(open => !open);
    this.refreshHud(this.host.session()?.state ?? null, true);
  }

  /** 共用角色按鈕依版型開啟面板或抽屜。 */
  protected toggleStats(): void {
    if (this.compact()) {
      this.toggleDrawer('stats');
      return;
    }
    this.desktopStatsOpen.update(open => !open);
    this.refreshHud(this.host.session()?.state ?? null, true);
  }

  /** 發佈正式 HUD 的即時戰況。試玩沿用自動選卡，因此不提供手動開選單。 */
  private refreshHud(state: BattleState | null, immediate = false): void {
    const arena = this.host.session();
    if (!arena || !state) return;
    const statsOpen = this.statsOpen();
    const showDps = this.dpsOpen();
    const sample = this.panelClock.sample(state, immediate, statsOpen, showDps, this.dpsView().elapsedSec);
    if (!sample) return;
    const context: HudContext = {
      state, simulator: arena.simulator, manifest: arena.manifest, baseInitConfig: arena.baseInitConfig,
      stageId: state.wave.stageId, translate: this.translate, label: this.translate.translate.bind(this.translate),
      mapId: arena.mapId, scene: arena.scene, story: arena.story, statsOpen, showDps,
      portraitUrl: this.portraitUrl, zenyIconUrl: arena.zenyIconUrl, minimapUrl: arena.minimapUrl,
    };
    this.hudView.set({ ...buildHudView(context, state), banking: false, bankCount: 0 });
    if (sample.dps) this.dpsView.set(sample.dps);
    if (!statsOpen) this.statView.set(null);
    else if (sample.stats || immediate) this.statView.set(buildStatView(context));
  }

  /** 在場景完成投影後定位腳下燈與地面槍線，畫面提示不改變模擬時間。 */
  private paint(state: BattleState): void {
    const session = this.host.session();
    if (!session?.scene || !this.trial || this.report()) return;
    const at = state.wave.elapsedMs;
    this.hud()?.paintCooldowns(state.player.skills);
    this.refreshHud(state);
    if (state.summary || state.player.dead || at >= GALLOP_TRIAL_DURATION_MS - 1e-6) {
      this.finish();
      return;
    }
    const info = this.trial.read();
    const marker = this.marker().nativeElement;
    const beam = this.beam().nativeElement;
    if (info.stoppedCount !== this.lastStoppedCount) {
      this.lastStoppedCount = info.stoppedCount;
      this.extinguishUntil = at + 440;
    }
    if (info.castCount !== this.lastCastCount) {
      this.lastCastCount = info.castCount;
      this.traceUntil = at + 420;
      this.extinguishUntil = 0;
    }
    // 沿用 HUD 已發佈的投影，讓光圈與血條在同一影格一起移動。
    const feet = this.hudView()?.playerBar;
    const mode = info.ready ? 'ready' : at < this.extinguishUntil ? 'extinguished' : '';
    marker.hidden = !feet || !mode;
    if (feet && mode) {
      marker.dataset['state'] = mode;
      marker.style.transform = `translate(${feet.x}px,${feet.y}px) translate(-50%, calc(-100% - 8px))`;
    }
    beam.hidden = true;
    if (!info.lastThrust || at >= this.traceUntil) return;
    const { origin, end } = info.lastThrust;
    const start = session.scene.projectPlayerFeet(origin.x, origin.y);
    const stop = session.scene.projectPlayerFeet(end.x, end.y);
    if (!start || !stop) return;
    const dx = stop.x - start.x;
    const dy = stop.y - start.y;
    beam.hidden = false;
    beam.style.transform = `translate(${start.x}px,${start.y}px) rotate(${Math.atan2(dy, dx)}rad)`;
    beam.style.width = `${Math.hypot(dx, dy)}px`;
  }
}
