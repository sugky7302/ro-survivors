import { MageDrillComponent } from './mage-drill.component';
import { activeAdvancement, advancedJobNameKey } from '@game/characters';
import { ChangeDetectionStrategy, Component, HostListener, ViewChild, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { getJob, jobTranslationKey } from '@game/jobs';
import { TrainingToolsComponent } from '@web/ui/training-tools';
import { BattlePhase, type BattleState } from '@game';
import { BattleSessionHost, battlePortraitUrl, pageDamageNumberOptions } from '@web/adapters/battle';
import { BattleArenaCanvasComponent } from '@web/ui/game-canvas';
import { BattleHudComponent, type BattleHudView } from '@web/ui/battle-hud';
import { BattleStatWindowComponent, type BattleStatWindowView } from '@web/ui/battle-stat-window';
import { DpsMeterComponent, type DpsView } from '@web/ui/dps-meter';
import { ArenaPanelClock, buildHudView, buildStatView } from '@web/ui/arena-panels';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';
import { readPracticeConfig } from '../api/read-practice-config';
import {
  CHEAT_USAGE, parseCheatCommand, PRACTICE_COMMANDS, practiceBattleConfig, practiceCommand, practiceIntent,
  practiceStats, type BattleSimulator, type PracticeConfig, type TrainingIntent,
} from '@game/stages';
import { TrainingHitLog } from '../model/training-hit-log';
import { trainingPageOptions } from '../model/training-page-options';

/** 使用獨立場次與角色複本訓練。離頁時由場次宿主釋放畫布，不建立存檔或結算。 */
@Component({
  selector: 'ro-training-ground-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [BattleSessionHost],
  imports: [MageDrillComponent, RouterLink, TrainingToolsComponent, TranslatePipe, BattleArenaCanvasComponent,
    BattleHudComponent, BattleStatWindowComponent, DpsMeterComponent],
  templateUrl: './training-ground.page.html',
  styleUrl: './training-ground.page.scss',
})
export class TrainingGroundPage {
  @ViewChild(BattleArenaCanvasComponent) private canvasHost?: BattleArenaCanvasComponent;
  @ViewChild(BattleHudComponent) private hud?: BattleHudComponent;
  protected readonly host = inject(BattleSessionHost);
  private readonly translate = inject(TranslateService);
  private readonly panelClock = new ArenaPanelClock();
  private readonly hitLog = new TrainingHitLog();
  protected readonly toolsOpen = signal(false);
  protected readonly historyOpen = signal(true);
  protected readonly hits = signal(this.hitLog.sample());
  private portraitUrl = '';
  protected readonly hudView = signal<BattleHudView | null>(null);
  protected readonly showDps = signal(true);
  protected readonly dpsView = signal<DpsView>({ entries: [], totalDamage: 0 });
  protected readonly statView = signal<BattleStatWindowView | null>(null);
  protected readonly paused = signal(false);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly loadError = signal('');
  protected readonly config = this.load();
  protected readonly preview = this.config && practiceStats(this.config);
  protected readonly toolsView = signal(this.config && trainingPageOptions(this.config));
  protected readonly status = signal<{ readonly key: string; readonly args?: Record<string, string> } | null>(null);

  /** 讀取角色複本。沒有有效角色時回角色選擇。 */
  private load(): PracticeConfig | undefined {
    try {
      const config = readPracticeConfig(this.route.snapshot.queryParamMap.get('characterId'));
      if (!config) void this.router.navigate(['/characters'], { replaceUrl: true });
      return config;
    } catch {
      this.loadError.set('training.errors.loadFailed');
      return undefined;
    }
  }

  /** 使用現行職業顯示名稱與性別變體。 */
  protected jobName(config: PracticeConfig): string {
    const { character } = config;
    const route = activeAdvancement(character);
    if (route) return advancedJobNameKey(route);
    const job = getJob(character.promotion ?? character.job);
    return job ? jobTranslationKey(job, character.look.gender === 'f' ? 'femaleName' : 'name') : character.job;
  }

  /** 掛載正式戰鬥的畫布與模擬器。訓練局不訂閱存檔、劇情與獎勵。 */
  async ngAfterViewInit(): Promise<void> {
    if (!this.config || !this.canvasHost) return;
    const arena = this.host.createSession(this.canvasHost.elements(), {
      config: practiceBattleConfig(this.config), debugEvents: false, damageNumbers: pageDamageNumberOptions,
    }, {
      readOverlays: () => ({ reward: false, dropReveal: false, compactDrops: true, options: false, picker: false }),
      requestPause: () => this.statView() ? this.toggleStats() : this.togglePause(),
      onHide: () => { if (!this.paused()) this.togglePause(); },
      onPaint: state => {
        this.hud?.paintCooldowns(state.player.skills);
        this.refresh(state);
      },
      onState: () => {},
      onStory: () => {},
      waitForStoryReward: () => false,
      onBattleEvents: events => this.hitLog.collect(events),
      onPresentationEvents: () => {},
      onCheckpoint: () => {},
      onAppearance: async (manifest, character, parts) => {
        const url = await battlePortraitUrl(manifest, character.look, parts);
        if (this.host.session() === arena) this.portraitUrl = url;
      },
      prepareTranslations: () => this.translate.preloadDomains(['job', 'stage', 'festival', 'chat', 'attribute', 'npc', 'wiki']),
    });
    try {
      await arena.mount();
      if (this.host.session() !== arena || !arena.visible()) return;
      this.refresh(arena.state, true);
    } catch {
      if (this.host.session() !== arena) return;
      this.host.unmount({ releaseContext: true });
      this.loadError.set('training.errors.loadFailed');
    }
  }

  /** 以同一份單局狀態更新可見面板。工具操作與面板切換立即顯示結果。 */
  private refresh(state: BattleState | null, immediate = false, statsOpen = !!this.statView()): void {
    const arena = this.host.session();
    if (!state || !arena || !this.config) return;
    const sample = this.panelClock.sample(state, immediate, statsOpen, this.showDps(), this.dpsView().elapsedSec);
    if (!sample) return;
    this.hits.set(this.hitLog.sample());
    const context = {
      state, simulator: arena.simulator, manifest: arena.manifest, baseInitConfig: arena.baseInitConfig,
      stageId: this.config.stageId, translate: this.translate, label: this.translate.translate.bind(this.translate),
      mapId: arena.mapId, scene: arena.scene, story: arena.story, statsOpen, showDps: this.showDps(),
      portraitUrl: this.portraitUrl, zenyIconUrl: arena.zenyIconUrl, minimapUrl: arena.minimapUrl,
    };
    this.hudView.set(buildHudView(context, state));
    if (sample.dps) this.dpsView.set(sample.dps);
    if (!statsOpen) this.statView.set(null);
    else if (sample.stats || immediate) this.statView.set(buildStatView(context));
    this.paused.set(state.phase === BattlePhase.Paused);
    const tools = this.toolsView();
    if (tools && (tools.status !== 'ready' || tools.level !== state.player.level)) {
      this.toolsView.set({ ...tools, status: 'ready', level: state.player.level });
    }
  }

  /** 清除顯示紀錄，保留正式模擬與累積傷害。 */
  protected clearHits(): void {
    this.hitLog.clear();
    this.hits.set(this.hitLog.sample());
  }

  /** 暫停或繼續目前訓練，清除暫停前的移動目的地。 */
  protected togglePause(): void {
    const arena = this.host.session();
    if (!arena?.simulator || !arena.visible()) return;
    arena.clearMovement();
    arena.state = arena.simulator.setPaused(!this.paused());
    this.refresh(arena.state, true);
  }

  /** 切換能力值明細，不改變單局時間。 */
  protected toggleStats(): void {
    this.refresh(this.host.session()?.state ?? null, true, !this.statView());
  }

  /** 本次訓練的 DPS 開關不寫入正式偏好。 */
  protected toggleDps(): void {
    this.showDps.update(open => !open);
    this.refresh(this.host.session()?.state ?? null, true);
  }

  /** 輸入工具欄位時保留原生按鍵。 */
  @HostListener('window:keydown', ['$event'])
  protected onKey(event: KeyboardEvent): void {
    if (event.repeat || event.altKey || event.metaKey || event.ctrlKey ||
        (event.target instanceof HTMLElement && event.target.closest('input,select,textarea,[contenteditable]'))) return;
    if (event.key.toLowerCase() === 'c') this.toggleStats();
    if (event.key.toLowerCase() === 'k') this.toggleDps();
  }

  /** 只送到畫面就緒的訓練局。操作後重新取樣，暫停時也能查閱變更。 */
  private apply(action: (simulator: BattleSimulator) => string): void {
    const arena = this.host.session();
    if (!arena?.visible() || !arena.simulator) {
      this.status.set({ key: this.loadError() || 'training.status.pendingArena' });
      return;
    }
    this.status.set({ key: action(arena.simulator) });
    arena.state = arena.simulator.getState();
    this.refresh(arena.state, true);
  }

  /** 將已驗證的工具操作交給訓練模式。 */
  protected onIntent(intent: TrainingIntent): void {
    this.apply(simulator => practiceIntent(simulator, intent));
  }

  /** 沿用指令語法，說明清單只列出訓練局可用的指令。 */
  protected onCommand(event: SubmitEvent, text: string): void {
    event.preventDefault();
    if (!text.trimStart().startsWith('/')) {
      this.status.set({ key: 'training.errors.invalidCommand' });
      return;
    }
    const result = parseCheatCommand(text, true);
    if (result.kind === 'command') {
      this.apply(simulator => practiceCommand(simulator, result.command));
    } else if (result.kind === 'help') {
      this.status.set({ key: 'training.errors.commandUsage', args: { command: PRACTICE_COMMANDS.map(kind => CHEAT_USAGE[kind]).join(' · ') } });
    } else if (result.kind === 'usage') {
      this.status.set({ key: 'training.errors.commandUsage', args: { command: result.usage } });
    } else {
      this.status.set({ key: 'training.errors.invalidCommand' });
    }
  }
}
