import { buildPaperdollLook } from '@web/adapters/manage-cosmetics';
import { SlotCharacterPreviewComponent } from '@web/adapters/slot-character-preview';
import { careerChoices, noviceOutfit, saveCareer, type CareerChoice } from '../model/novice';
import { firstRunTrial } from '@web/adapters/storage';
import { isWizardTrialTalent } from '@game/skills';
import { DOCUMENT, NgTemplateOutlet, PercentPipe } from '@angular/common';
import { DropRevealQueue } from '../model/loot/drop-reveal-queue';
import { ArenaPanelClock, buildHudView, buildStatView, type BattleViewContext } from '@web/ui/arena-panels';
import { BattleArenaCanvasComponent } from '@web/ui/game-canvas';
import {
  BattleSessionHost, BossPracticeStore, pageDamageNumberOptions, battlePortraitUrl, type BattleScene, type BattleArenaMountOptions,
} from '@web/adapters/battle';
import {
  type BattleEndlessState, type BattleInitConfig, type BattlePickerState, type BattleSimulator,
  type BattleSummary, type StoryController, nextTowerSpeed, type LocalTowerReplay, type TowerDemoSpeed,
  type TowerSpeed, storyAdvancement, storyPromotions, storyWeaponIds, type StoryRewardChoice, canSaveBattle,
  resolveExpeditionStart, RunMode, shouldConsumeSnapshot, battleRewards, type DifficultyPace, getWorldEntryForStage,
} from '@game/stages';
import {
  type BattleEvent, BattlePhase, type BattleState, type BattleDebugCommand as CheatCommand,
  BOSS_TREE_RULES, isNovicePromotionTime, resolveRunReturnHub, type RunSnapshotV1,
} from '@game';
import { BattleStatWindowComponent, type BattleStatWindowView } from '@web/ui/battle-stat-window';
import { readProgressValue } from '@web/adapters/save-game';
import { ChatLog } from '@web/adapters/chat-log';
import { ChatLogComponent } from '@web/ui/chat-log';
import { battleChatSkill, recordBattleChat } from '../model/battle-chat-log';
import { appendCompactNotices, compactNoticeChanges, type CompactNotice, type CompactNoticeSnapshot } from '../model/compact-notices';
import type { AssetManifest } from '@web/adapters/assets';
import type { PaperdollEquipmentLook } from '@renderer';
import { CharacterRepository } from '@web/adapters/character';
import { type Character, type CharacterLook, normalizeCharacter } from '@game/characters';
import {
  ACHIEVEMENT_STORAGE_KEY, achievementArgs, completedAchievements, normalizeAchievements, type AchievementProgress,
} from '@game/inventory';
import { getRarityByIndex } from '@web/shared/rarity';
import { getMonster } from '@game/monsters';
import { isAssassinTrialId } from '@game';
import {
  findLocalTowerReplay, removeOutdatedTowerReplays, readTowerSpeed, saveLocalTowerReplay, writeTowerSpeed,
} from '@web/adapters/storage/tower';
import { DifficultyRepository } from '@web/adapters/difficulty';
import { RunProgress } from '@web/adapters/run-progress';
import { StoryRewardComponent } from '@web/ui/run-progress';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { TranslatePipe, TranslateService, type TranslationArgs } from '@web/adapters/locale';
import { OverlayService, RoButtonDirective } from '@web/ui/controls';
import { OptionsComponent } from '@web/ui/options';
import { battleConfig } from '../model/battle-entry';
import { buildDropRevealItemView } from '../model/loot/drop-reveal';
import { buildSummaryLootItems } from '../model/loot/summary-loot';
import { StoryDialogueComponent } from './story-dialogue/story-dialogue.component';
import { DemoBarComponent } from './demo-bar/demo-bar.component';
import { LevelUpPickerComponent, type PickerView } from '@web/ui/level-up-picker';
import { battleHudUiScale, BattleHudComponent, resolveBattleHudLayout, type BattleHudDrawer, type BattleHudView } from '@web/ui/battle-hud';
import { DropRevealComponent, type DropRevealItemView } from '@web/ui/drop-reveal';
import { DpsMeterComponent, type DpsView } from '@web/ui/dps-meter';
import { PauseSummaryComponent, type PauseSummaryView } from '@web/ui/pause-summary';
import { PlayerPreferencesRepository } from '@web/adapters/player-settings';
import { dpsMemoryValue, dpsToggleNext, shouldAutoPause } from '../model/battle-page.rules';
import { newRunSettleId, towerContinueQueryParams, towerHudScoreText } from '../model/tower-display.rules';
import {
  afterNextRender, AfterViewInit, ChangeDetectionStrategy, Component, HostListener, Injector, OnDestroy, ViewChild, computed, inject,
  effect, signal,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { buildWarmupPickerView, pickerView } from '../model/progression/picker-view';
import { toSummaryView } from '../model/summary/summary-view';
import { buildGoalLines } from '../model/summary/goal-lines';
import { goalNameKey, goalRunChange, sameGoal, type GoalChange } from '@game/stages';
import { AdventureGoalRepository } from '@web/adapters/adventure-goals';

declare const ngDevMode: boolean | undefined;

/** DPS 面板開關的本機鍵，原作 `px="ro-survivors.dps-open"`。 */
const DPS_OPEN_KEY = 'ro-survivors.dps-open';

/** 組裝戰場、操作介面與路由生命週期。離開頁面時釋放本局資源。 */
@Component({
  selector: 'app-battle',
  providers: [BattleSessionHost],
  imports: [SlotCharacterPreviewComponent, NgTemplateOutlet, PercentPipe, BattleArenaCanvasComponent, ChatLogComponent, LevelUpPickerComponent, BattleHudComponent, DropRevealComponent, DpsMeterComponent, PauseSummaryComponent, OptionsComponent, StoryDialogueComponent, RoButtonDirective, StoryRewardComponent, DemoBarComponent, TranslatePipe, BattleStatWindowComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './battle.page.html',
  styleUrl: './battle.page.css',
})
export class BattlePage implements AfterViewInit, OnDestroy {

  @ViewChild(BattleArenaCanvasComponent, { static: true }) private canvasHost!: BattleArenaCanvasComponent;
  // 只有掛載與卸載會替換場次。固定步更新不把完整戰況寫入 Signal。
  private readonly host = inject(BattleSessionHost);
  private readonly arena = this.host.session;

  /** 正式頁透過掛載讀取目前戰況供各視窗使用。 */
  private get state(): BattleState | null { return this.arena()?.state ?? null; }

  /** 操作模擬器後發佈新的戰況。 */
  private set state(value: BattleState | null) {
    const arena = this.arena();
    if (arena) arena.state = value;
  }

  /** 取得已掛載的模擬器，供選卡和正式局結算操作使用。 */
  private get simulator(): BattleSimulator | null { return this.arena()?.simulator ?? null; }

  /** 取得劇情目標和選擇獎勵所需的控制器。 */
  private get story(): StoryController | undefined { return this.arena()?.story; }

  /** HUD 與掉落介面共用場景已載入的素材索引。 */
  private get manifest(): AssetManifest | null { return this.arena()?.manifest ?? null; }

  /** 與耗用物品及塔的結算共用入場設定。 */
  private get baseInitConfig(): BattleInitConfig | null { return this.arena()?.baseInitConfig ?? null; }

  /** 取得目前畫布的螢幕座標投影。 */
  private get scene(): BattleScene | null { return this.arena()?.scene ?? null; }

  /** 取得素材索引用於場景和小地圖的 ID。 */
  private get mapId(): string { return this.arena()?.mapId ?? ''; }

  /** 決定是否繪製頁面的載入覆層。 */
  protected sceneVisible(): boolean { return this.arena()?.visible() ?? false; }

  protected readonly hudView = signal<BattleHudView>({ hp: 0, maxHp: 1, exp: 0, expNext: 1, level: 1, elapsedMs: 0, kills: 0, combo: 0, playerName: '', jobLabel: '', skills: [], banking: false, bankCount: 0, minimap: null });
  protected readonly dpsView = signal<DpsView>({ entries: [], totalDamage: 0 });
  protected readonly showDps = signal(false);
  protected readonly picker = signal<BattlePickerState | null>(null);
  /** 戰鬥閒置時預先建立的隱藏選單（暖身首次縮放版面與素材解碼）。 */
  protected readonly pickerWarmupView = signal<PickerView | null>(null);
  /** 暖身只排程一次，避免重複建立隱藏選單。 */
  private pickerWarmupScheduled = false;
  /** 暖身副本已建立並移除，供量測與測試確認。 */
  pickerWarmupDone = false;
  protected readonly summary = signal<PauseSummaryView | null>(null);
  private readonly reveals = new DropRevealQueue();
  protected readonly dropRevealView = computed(() => this.reveals.visible(!!this.picker()));
  private static readonly INITIAL_PHASE: BattlePhase = 'running';
  protected readonly careers = signal<CareerChoice[]>([]);
  protected readonly selectedCareer = signal<CareerChoice | null>(null);
  protected readonly changingJob = signal(false);
  protected readonly changeError = signal(false);
  protected readonly firstStrike = signal(false);
  private firstKillAt?: number;

  /** 凍結戰局直至新造型就緒。重複按鈕或離場後的載入結果不得覆寫角色。 */
  protected async confirmCareer(): Promise<void> {
    const choice = this.selectedCareer();
    const arena = this.arena();
    const base = arena?.baseInitConfig;
    const manifest = arena?.manifest;
    if (!choice || !this.careers().includes(choice) || this.changingJob() || !arena?.scene ||
        !manifest || !base || !firstRunTrial || this.characters.read().length) return;
    this.changingJob.set(true);
    this.changeError.set(false);
    try {
      const hero = choice.character;
      const parts = buildPaperdollLook(manifest, hero, choice.stash.inventory, {});
      await arena.scene.setPlayerLook(hero.look, parts);
      if (this.destroyed || this.arena() !== arena || this.characters.read().length) return;
      const config: BattleInitConfig = {
        ...base, noviceTrial: undefined, firstRunManual: false, firstRunDemo: false,
        character: { ...hero, expedition: { core: choice.core, banished: [] } }, stash: choice.stash,
      };
      const promoted = arena.simulator?.promoteNovice?.(config);
      if (!promoted) throw new Error('無法套用轉職。');
      saveCareer(this.storage, choice);
      this.characters.select(hero.id);
      firstRunTrial.started = true;
      firstRunTrial.characterId = hero.id;
      firstRunTrial.core = choice.core;
      this.character = hero;
      arena.baseInitConfig = config;
      arena.state = promoted;
      this.careers.set([]);
      this.selectedCareer.set(null);
      void this.renderHudPortrait(manifest, hero.look, parts);
      this.syncState(true);
    } catch {
      this.changeError.set(true);
    } finally {
      this.changingJob.set(false);
    }
  }

  /** 顯示原作技能名，與戰鬥聊天和右下招牌一致。 */
  protected careerSkill(id: string): string {
    return battleChatSkill(this.translate, id);
  }

  protected readonly guide = signal<BattleState['firstRun']>(undefined);
  protected readonly chiefHp = signal<number | null>(null);
  protected readonly impact = signal('');
  protected readonly guideMessage = signal('');
  protected readonly signatureName = signal('');
  protected readonly landing = signal<{ x: number; y: number; radius: number; jump: number } | null>(null);
  protected readonly hitEdge = signal(false);
  protected readonly running = BattlePhase.Running;
  private hitAt = -1;
  private gemAt = -1;

  /** 僅在戰鬥中接收集滿的招式，視窗關閉後不補按。 */
  protected fireSignature(): void {
    const run = this.guide();
    if (run?.manual && run.charge >= run.capacity && this.phase() === BattlePhase.Running &&
        !this.picker() && !this.hasActiveDropReveal() && !this.showOptions()) this.arena()?.requestSignature();
  }

  /** 用戰鬥時鐘同步提示與落點，暫停和選卡不消耗反應時間。 */
  private updateGuide(state: BattleState): void {
    const run = state.firstRun;
    this.guide.set(run);
    if (!run) return;
    const now = state.wave.elapsedMs;
    const name = battleChatSkill(this.translate, run.core);
    this.signatureName.set(name);
    if (this.gemAt < 0 && run.gems) this.gemAt = now;
    if (this.hitAt < 0 && state.damageLog.some(d => d.skillId === run.core && d.totalDamage > 0)) this.hitAt = now;
    const chief = run.bossId && !run.bossDown ? state.monsters.find(m => m.id === run.bossId) : undefined;
    this.chiefHp.set(chief ? 100 * chief.hp / chief.maxHp : null);
    const burst = run.burst;
    this.impact.set(burst && now - burst.at < 1450 ?
      this.label(burst.kills ? 'global.trial.sweep' : 'global.trial.strike', { name, n: burst.kills || burst.hits }) : '');
    const point = run.landing;
    const foot = point && this.scene?.projectPlayerFeet(point.x, point.y);
    this.landing.set(point && foot ? {
      x: foot.x, y: foot.y, radius: point.radius * foot.scale,
      jump: 110 * Math.sin(Math.PI * (point.at - now) / 1600),
    } : null);
    const feedback = run.feedback && run.feedback.until > now ? run.feedback : null;
    this.hitEdge.set(feedback?.key === 'hit');
    if (run.novice && state.wave.kills && this.firstKillAt === undefined) this.firstKillAt = now;
    this.firstStrike.set(!!run.novice && this.firstKillAt !== undefined && now - this.firstKillAt < 1900);
    const key = point ? (chief ? 'chiefJump' : 'jump') : feedback?.key ??
      (run.novice ? this.firstStrike() ? 'firstKill' : this.gemAt < 0 ? 'gems' : 'nextJob' :
        run.promotedAt !== undefined && now - run.promotedAt < 3100 ? 'promoted' :
        this.hitAt >= 0 && now - this.hitAt < 1900 ? 'learn' :
        this.gemAt >= 0 && now - this.gemAt < 1350 ? 'firstGem' :
        this.gemAt < 0 && now < 8500 ? 'gems' :
        run.manual && !run.casts && run.charge === run.capacity ? 'ready' :
        run.manual && this.gemAt >= 0 && now - this.gemAt < 4500 ? 'gather' : '');
    this.guideMessage.set(key ? this.label('global.trial.' + key, { name, n: feedback?.value ?? 0 }) : '');
  }

  protected readonly phase = signal<BattlePhase>(BattlePage.INITIAL_PHASE);
  /** 以暫停時的戰利品帳本顯示本局已取得的道具。 */
  protected readonly pausedLoot = computed(() => {
    const loot = this.phase() === BattlePhase.Paused ? this.state?.loot : undefined;
    if (!loot) return null;
    return buildSummaryLootItems({
      lootGear: loot.gear, lootCards: loot.cards, lootEggs: loot.eggs, lootJewels: loot.jewels, runBalls: loot.balls,
    }, this.manifest, (key, args) => this.label(key, args), this.translate.locale(), this.character?.job);
  });
  protected readonly error = signal<string | undefined>(undefined);
  protected readonly dialogue = signal<StoryController['dialogue']>(undefined);
  protected readonly quest = signal<(ReturnType<StoryController['objective']> & { arrow?: string }) | undefined>(undefined);
  protected readonly failedSettlement = signal(false);
  protected readonly canSuspend = signal(false);
  protected readonly reward = signal<{ character: Character; stage: string } | null>(null);
  protected readonly showOptions = signal(false);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly viewportWidth = signal(this.document.defaultView?.innerWidth ?? 0);
  protected readonly hudLayout = signal(this.readHudLayout());
  protected readonly hudUiScale = computed(() => battleHudUiScale(this.hudLayout(), this.viewportWidth()));
  protected readonly compactHud = computed(() => this.hudLayout() !== 'desktop');
  protected readonly activeDrawer = signal<BattleHudDrawer | null>(null);

  /** 視窗比例決定版型，保持現有的滑鼠、觸控與鍵盤輸入。 */
  private readHudLayout() {
    const viewport = this.document.defaultView;
    return viewport ? resolveBattleHudLayout(viewport.innerWidth, viewport.innerHeight) : 'desktop';
  }

  /** 保留窄版各方向的抽屜，只有切換桌面家族時才清除。 */
  @HostListener('window:resize')
  protected onViewportResize(): void {
    const next = this.readHudLayout();
    this.viewportWidth.set(this.document.defaultView?.innerWidth ?? 0);
    if ((next === 'desktop') !== (this.hudLayout() === 'desktop')) {
      this.hudRef?.closeMenu();
      this.pendingNotices.set([]);
      this.careers.set([]);
    this.selectedCareer.set(null);
    this.firstKillAt = undefined;
    this.noticeSnapshot = undefined;
      this.activeDrawer.set(null);
      this.closeStatsWindow();
    }
    this.hudLayout.set(next);
  }

  /** 選卡、對話等畫面獨占暫停操作時，移除戰鬥暫停按鈕。 */
  protected canShowPause(): boolean {
    return this.sceneVisible() && this.phase() === BattlePhase.Running && !this.activeReplay()
      && !this.dialogue() && !this.reward() && !this.showOptions() && !this.picker() && !this.hasActiveDropReveal();
  }

  protected readonly endlessView = signal<BattleEndlessState | null>(null);
  protected readonly hordeAnnouncement = signal(false);
  private readonly pendingNotices = signal<readonly CompactNotice[]>([]);
  protected readonly compactNotice = computed(() => {
    const first = this.pendingNotices()[0];
    if (!first || !this.compactHud() || this.activeDrawer() || this.hudRef?.menuVisible()
      || this.picker() || this.dialogue() || this.phase() === BattlePhase.Paused) return undefined;
    return first;
  });
  private noticeSnapshot?: CompactNoticeSnapshot;
  protected readonly chestCostNotice = signal<{ readonly have: number; readonly cost: number } | null>(null);
  /** 讀取目前塔樓倍速。 */
  protected towerSpeed(): TowerSpeed { return this.arena()?.towerSpeed() ?? 1; }
  /** 略過展示屬局外設定（選項 → 遊戲）。 */
  private readonly compactDrops = computed(() => this.preferences.preferences().compactDrops);

  /** 取得展示列可播放的塔樓錄製資料。 */
  protected activeReplay(): LocalTowerReplay | null { return this.arena()?.activeReplay() ?? null; }

  /** 回報已消費的塔樓錄製 tick。 */
  protected replayTick(): number { return this.arena()?.replayTick() ?? 0; }

  /** 回報播放或暫停狀態。 */
  protected replayPlaying(): boolean { return this.arena()?.replayPlaying() ?? true; }

  /** 回報展示列使用的回放倍速。 */
  protected replaySpeed(): TowerDemoSpeed { return this.arena()?.replaySpeed() ?? 1; }

  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  private readonly difficulty = inject(DifficultyRepository);
  protected readonly bossPractice = inject(BossPracticeStore);
  private readonly runs = inject(RunProgress);
  private readonly characters = inject(CharacterRepository);
  @ViewChild(ChatLogComponent) private chatPanel?: ChatLogComponent;
  private readonly chat = inject(ChatLog);
  private readonly preferences = inject(PlayerPreferencesRepository);
  private readonly translate = inject(TranslateService);
  private readonly goalRepo = inject(AdventureGoalRepository);

  /** 為技能、道具與既有續玩資料查詢目前語系的顯示文字。 */
  private label(source: string, args?: TranslationArgs): string {
    return this.translate.translate(source, args);
  }

  private readonly overlay = inject(OverlayService);
  private readonly lootToastIds: number[] = [];
  @ViewChild('hud') private hudRef?: BattleHudComponent;

  private stageId = '';
  private returnHub: ReturnType<typeof resolveRunReturnHub>;
  private portraitUrl = '';
  private towerFloorMode = false;
  private towerSaveUsedFlag = false;
  private panelClock = new ArenaPanelClock();
  private hordeAnnouncementTimer?: ReturnType<typeof setTimeout>;
  private chestCostNoticeTimer?: ReturnType<typeof setTimeout>;
  private character?: Character;
  private rewardChoice?: StoryRewardChoice;
  private characterId?: string;
  private settled = false;
  private settlementAttempted = false;
  private savedSummary: PauseSummaryView | null = null;
  private runSettleId = newRunSettleId();
  private resumedStoryCheckpoint?: RunSnapshotV1;
  private destroyed = false;
  /** `?debug=events` 時把 `char_exp` 事件寫進 `window.__charExpLog`（只在除錯模式生效）。 */
  private debugEvents: boolean = false;
  private loadedOnce = false;
  private querySub: { unsubscribe: () => void } | null = null;

  /** 讀取初始網址並在查詢條件改變時重建場次。 */
  async ngAfterViewInit(): Promise<void> {
    // 選單和抽屜會蓋住提示。收起後重新計時，讓玩家能完整讀完同一則訊息。
    effect(onCleanup => {
      if (!this.compactNotice()) return;
      const timer = setTimeout(() => this.pendingNotices.update(queue => queue.slice(1)), 2100);
      onCleanup(() => clearTimeout(timer));
    }, { injector: this.injector });
    void this.startBattle();
    this.querySub = this.route.queryParamMap.subscribe((params) => {
      if (!this.loadedOnce) {
        this.loadedOnce = true;
        return;
      }
      void this.reloadBattle();
    });
  }

  /** 載入戰鬥場景與行走格，建立模擬器並在畫面就緒後啟動迴圈。 */
  private async startBattle(): Promise<void> {
    // 每局重新產生結算 ID（原作每局 settleId 唯一，避免第二層被當成重複結算）。
    this.runSettleId = newRunSettleId();
    this.resumedStoryCheckpoint = undefined;
    this.bossPractice.clear();
    try {
      this.showDps.set(this.storage.read(DPS_OPEN_KEY) === '1');
    } catch {
      // 預設隱藏。
    }
    const query = this.route.snapshot.queryParamMap;
    const id = query.get('characterId') ?? this.characters.activeId();
    const roster = this.characters.read();
    const intro = firstRunTrial?.mode === 'on' && !roster.length && query.get('intro') === '1' &&
      !id && !query.has('resume') && !query.has('stageId') && !query.has('replayId')
      ? noviceOutfit(firstRunTrial.gender()) : undefined;
    if (firstRunTrial?.mode === 'on' && query.get('intro') === '1' && !intro) {
      await this.router.navigate(['/characters'], { replaceUrl: true });
      return;
    }
    const character = intro?.character ?? roster.find((entry) => entry.id === id);
    if (!character) {
      void this.router.navigate(['/characters']);
      return;
    }
    this.characterId = character.id;
    const stageId = query.get('stageId') ?? 'prontera';
    // 除錯模式：把每殺經驗寫進 window.__charExpLog 供 QA 讀取。
    this.debugEvents = query.get('debug') === 'events';
    this.stageId = stageId;
    this.returnHub = resolveRunReturnHub(stageId, query.get('returnHub'));
    const replayId = query.get('replayId');
    if (!replayId && stageId === 'endless') removeOutdatedTowerReplays(this.storage, BOSS_TREE_RULES);
    const replay = replayId ? findLocalTowerReplay(this.storage, replayId) : undefined;
    const wantsResume = !replayId && query.get('resume') === '1';
    const start = resolveExpeditionStart({
      stageId, character: normalizeCharacter(character), replayRequested: !!replayId, replay, wantsResume,
      read: replayId ? { state: 'empty', snapshot: null } : this.runs.inspect(character.id),
      floor: Number(query.get('floor')),
    });
    if (!start.ok) {
      if (start.reason === 'replay-newer') this.error.set('battle.loot.replayNeedsNewerVersion');
      else this.backToTownWithResumeFailure(start.reason);
      return;
    }
    const { requestedFloor, snapshot } = start;
    const resume = snapshot !== undefined;
    if (snapshot) this.returnHub = resolveRunReturnHub(stageId, snapshot.returnHub);
    this.towerFloorMode = stageId === 'endless' && requestedFloor !== undefined && requestedFloor > 1;
    this.towerSaveUsedFlag = stageId === 'endless' && resume;
    const baseConfig = battleConfig(
      this.storage, roster, character, stageId,
      this.difficulty.load(true), query.get('incense') === '1', resume, requestedFloor, replay ? RunMode.Replay : RunMode.Expedition,
    );
    if (!baseConfig) {
      this.backToTownWithResumeFailure(wantsResume ? 'blocked' : null);
      return;
    }
    const trial = query.get('trial');
    const knightTalentTrial = this.route.snapshot.data['knightTalentTrial'] === true &&
      (trial === 'trident' || trial === 'ironwall') ? trial : undefined;
    const wizardTalent = this.route.snapshot.data['wizardTalentsTrial'] === true ? query.get('talent') : null;
    const trialTalent = query.get('talent');
    const assassinTrial = this.route.snapshot.data['assassinTrial'] === true && isAssassinTrialId(trialTalent) ? trialTalent : undefined;
    const config: typeof baseConfig = intro ? {
      ...baseConfig, character: { ...intro.character, expedition: { core: 'envenom', banished: [] } },
      stash: intro.stash, firstRunManual: false, noviceTrial: true, officialTalents: true,
    } : assassinTrial ? { ...baseConfig, assassinTrial, seed: 4373 } : isWizardTrialTalent(wizardTalent)
      ? { ...baseConfig, wizardTalentsTrial: wizardTalent, seed: 4373 }
      : this.route.snapshot.data['gunpowderBashTrial'] === true
        ? { ...baseConfig, gunpowderBashTrial: true as const, seed: 4373 }
        : knightTalentTrial ? { ...baseConfig, knightTalentTrial, seed: 4373 }
          : { ...baseConfig, ...(!baseConfig.isStory && !baseConfig.training && { officialTalents: true as const }) };

    const newbie = firstRunTrial;
    const guided = newbie && !newbie.started && newbie.characterId === character.id && newbie.core &&
      !resume && !replay && stageId === 'prontera' && !config.isStory && !config.training &&
      !character.record.runs && !config.achievementProgress?.runs;
    if (guided) newbie.started = true;
    this.character = config.character;
    if (resume && config.isStory) this.resumedStoryCheckpoint = snapshot;
    if (resume && snapshot?.runId) this.runSettleId = snapshot.runId;
    const arena = this.host.createSession(this.canvasHost.elements(), {
      config: guided ? {
        ...config, firstRunManual: newbie.manual(),
        ...(newbie.mode === 'on' && { firstRunDemo: false }),
        character: { ...config.character, expedition: { core: newbie.core, banished: [] } },
      } : config,
      ...(resume && snapshot && { snapshot }),
      ...(replay && { replay }),
      debugEvents: this.debugEvents,
      damageNumbers: pageDamageNumberOptions,
      ...((typeof ngDevMode === 'undefined' || ngDevMode) && {
        prepareTrialBattle: this.route.snapshot.data['prepareTrialBattle'] as BattleArenaMountOptions['prepareTrialBattle'],
      }),
    }, {
      readOverlays: () => ({
        reward: this.reward() !== null || this.careers().length > 0,
        dropReveal: this.hasActiveDropReveal(),
        compactDrops: this.compactDrops(),
        options: this.showOptions(),
        picker: this.picker() !== null,
      }),
      requestPause: () => {
        if (this.hudRef?.closeMenu()) return;
        if (this.state?.phase !== BattlePhase.Paused && this.activeDrawer()) this.closeDrawer();
        else if (this.state?.phase !== BattlePhase.Paused && this.statsOpen()) this.closeStatsWindow();
        else this.togglePause();
      },
      onState: immediate => this.syncState(immediate),
      onStory: () => this.refreshStory(),
      waitForStoryReward: () => this.waitForStoryReward(),
      onBattleEvents: (events) => {
        recordBattleChat(this.chat, events, this.translate, this.manifest ?? undefined);
        this.chat.flush(performance.now());
      },
      onPresentationEvents: (state, events) => this.presentBattleEvents(state, events),
      onPaint: (state, updateRewards) => {
        if ((state.pendingPicker || this.savedSummary) && !this.arena()?.hasPendingLootPresentation) {
          this.syncState(false, true);
        }
        // 冷卻弧每幀更新，其餘 HUD 維持原有節流。
        this.hudRef?.paintCooldowns(state.player.skills);
        this.throttleHud(state, updateRewards);
      },
      onCheckpoint: () => { this.checkpoint(); },
      onBossArrive: capture => this.bossPractice.save(capture),
      onHide: () => this.saveOnHide(),
      onAppearance: (manifest, character, parts) => { void this.renderHudPortrait(manifest, character.look, parts); },
      prepareTranslations: () => this.translate.preloadDomains(['talent', 'job', 'stage', 'festival', 'chat', 'attribute', 'npc', 'wiki']),
    });
    if (stageId === 'endless') arena.towerSpeed.set(readTowerSpeed(this.storage));
    try {
      await arena.mount();
      // 自動選卡與自動開寶箱屬局外設定，進場時套用到本局。
      if (this.arena() === arena && !replay && !config.isStory) {
        const { autoPickCards, autoOpenChests } = this.preferences.preferences();
        if (autoPickCards) this.autoSelectSkills(true);
        if (autoOpenChests) this.autoSelectChests(true);
      }
      if (this.arena() === arena && arena.visible()) this.schedulePickerWarmup();
    } catch {
      if (this.destroyed || this.arena() !== arena) return;
      this.teardownBattle();
      this.error.set('battle.ui.theGameCouldNotLoadPressToTryAgain');
    }
  }

  /** 保存可續玩的局，並撤除路由與畫布宿主。 */
  ngOnDestroy(): void {
    this.destroyed = true;
    this.querySub?.unsubscribe();
    this.checkpoint();
    this.teardownBattle({ releaseContext: true });
  }

  /** 停止目前戰鬥並清除只屬於這一局的畫面與公告。 */
  private teardownBattle(options?: { readonly releaseContext?: boolean }): void {
    this.hudRef?.closeMenu();
    this.noticeSnapshot = undefined;
    this.pendingNotices.set([]);
    clearTimeout(this.hordeAnnouncementTimer);
    this.hordeAnnouncementTimer = undefined;
    this.hordeAnnouncement.set(false);
    clearTimeout(this.chestCostNoticeTimer);
    this.chestCostNoticeTimer = undefined;
    this.chestCostNotice.set(null);
    this.host.unmount(options);
    this.chat.flush(performance.now(), true);
    for (const id of this.lootToastIds.splice(0)) this.overlay.dismissToast(id);

    // 每局狀態重置（第二層以後才不會因 settled=true 跳過結算）
    this.settled = false;
    this.settlementAttempted = false;
    this.savedSummary = null;
    this.panelClock = new ArenaPanelClock();
    this.closeStatsWindow();
    this.portraitUrl = '';
    this.rewardChoice = undefined;
    this.pickerWarmupView.set(null);
    this.pickerWarmupScheduled = false;
    this.pickerWarmupDone = false;
    this.towerFloorMode = false;
    this.towerSaveUsedFlag = false;
    this.character = undefined;

    this.picker.set(null);
    this.summary.set(null);
    this.reveals.clear();
    this.phase.set(BattlePage.INITIAL_PHASE);
    this.error.set(undefined);
    this.dialogue.set(undefined);
    this.quest.set(undefined);
    this.failedSettlement.set(false);
    this.canSuspend.set(false);
    this.reward.set(null);
    this.showOptions.set(false);
    this.endlessView.set(null);
    this.hudView.set({ hp: 0, maxHp: 1, exp: 0, expNext: 1, level: 1, elapsedMs: 0, kills: 0, combo: 0, playerName: '', jobLabel: '', skills: [], banking: false, bankCount: 0, minimap: null });
    this.dpsView.set({ entries: [], totalDamage: 0 });
  }

  /** 路由在同一頁換局時，先移除前一局的輸入、畫面與待處理通知。 */
  private async reloadBattle(): Promise<void> {
    this.checkpoint();
    this.teardownBattle();
    await this.startBattle();
  }

  /** 依頁面偏好處理遮蔽頁籤。宿主負責註冊與釋放監聽。 */
  private saveOnHide(): void {
    if (document.hidden) {
      this.checkpoint();
      // autoPause：切換分頁時自動暫停（依玩家偏好）。
      if (shouldAutoPause(this.preferences.preferences().autoPause, this.state?.phase ?? '', Boolean(this.story?.dialogue), Boolean(this.state?.summary))) {
        this.togglePause();
      }
    }
  }

  /** 原作 `onKey` 與 `bankKey`：輸入框、按住重複與組合鍵都不處理。K 切換 DPS，B 開啟累積升級。 */
  @HostListener('window:keydown', ['$event'])
  protected onKeydown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    if (target?.tagName === 'INPUT' || target?.closest('[data-chat-panel]') || event.defaultPrevented || event.isComposing || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (this.careers().length || this.showOptions() || this.dialogue() || this.reward() || this.hasActiveDropReveal()) return;
    const key = event.key.toLowerCase();
    if (key === 'f' && this.guide()?.manual) {
      event.preventDefault();
      this.fireSignature();
    } else if (key === 'enter' && !target?.closest('button, a, [role="tab"]') && this.sceneVisible()
      && !this.activeReplay() && this.state?.phase === BattlePhase.Running && !this.statsOpen() && !this.picker()) {
      event.preventDefault();
      if (this.compactHud() && this.activeDrawer() !== 'chat') {
        this.toggleDrawer('chat');
        afterNextRender(() => this.chatPanel?.focusComposer(), { injector: this.injector });
      } else {
        this.chatPanel?.focusComposer();
      }
    } else if (key === 'k') {
      event.preventDefault();
      this.toggleDps();
    } else if (key === 'b') {
      event.preventDefault();
      this.pressBank();
    } else if (key === 'c') {
      // 使用者 2026-12-08：C 開關角色資訊視窗（與城鎮的角色視窗一致，戰鬥中原本沒有用到 C）。
      event.preventDefault();
      this.toggleStatsWindow();
    }
  }

  /** 交還鍵盤給聊天面板。先清除移動按鍵與滑鼠路徑。 */
  protected focusBattleChat(): void {
    this.arena()?.clearMovement();
  }

  /** 執行局內命令並歸還戰鬥輸入。第一次作弊就覆寫舊的正常續玩快照。 */
  protected applyChatCommand(command: CheatCommand): void {
    if (!this.simulator || !this.state || this.state.summary || this.activeReplay()) {
      this.chat.system('chat.command.unavailable');
      return;
    }
    if (!this.preferences.preferences().cheatsEnabled) { this.chat.system('chat.command.disabled'); return; }
    const first = !this.state.cheat;
    const input = command.kind === 'item' && this.manifest?.items[command.id]
      ? { ...command, knownMaterial: true as const } : command;
    const error = this.simulator.applyCheat(input);
    if (error) { this.chat.system(error); return; }
    this.chatPanel?.endTyping();
    this.state = this.simulator.getState();
    if (this.state.phase === BattlePhase.Paused && !this.showOptions() && !this.story?.dialogue) {
      this.state = this.simulator.setPaused(false);
    }
    if (first) this.checkpoint();
    this.chat.system('chat.command.applied', { name: `/${command.kind}` });
    if (command.kind === 'item') {
      const name = this.manifest?.items[command.id]?.name;
      this.chat.system('chat.system.itemCount', { n: command.count, item: name ? this.label(`equipment.${command.id}.assetName`) : String(command.id) });
    }
    this.syncState();
    this.throttleHud(this.state);
  }

  /** 循環塔樓倍速並保存玩家偏好。 */
  protected cycleTowerSpeed(): void {
    const next = nextTowerSpeed(this.towerSpeed());
    this.arena()?.towerSpeed.set(next);
    try {
      writeTowerSpeed(this.storage, next);
    } catch {
      // 忽略本機寫入錯誤。
    }
  }

  /** 將剩餘毫秒向上取整後顯示分秒。 */
  protected formatClock(ms: number): string {
    const sec = Math.max(0, Math.ceil(ms / 1000));
    return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  }

  /** 原作 HUD 計分板：樓層模式顯示「Por pisos」，否則顯示分數。 */
  protected towerScoreText(tower: BattleEndlessState): string {
    const text = towerHudScoreText(tower.floorsNext, tower.score);
    return text === 'Por pisos' ? this.translate.translate('battle.ui.floorByFloor') : `${this.translate.translate('battle.ui.score')} ${text}`;
  }

  /** 以目前樓層的配額計算進度，無配額時視為完成。 */
  protected quotaPct(tower: BattleEndlessState): number {
    if (tower.quota <= 0) return 100;
    return Math.min(100, Math.max(0, (tower.floorScore / tower.quota) * 100));
  }

  /** 切換塔樓錄製播放。 */
  protected toggleReplayPlay(): void { this.arena()?.toggleReplayPlay(); }

  /** 更新展示列的回放倍速。 */
  protected setReplaySpeed(speed: TowerDemoSpeed): void { this.arena()?.setReplaySpeed(speed); }

  /** 將展示列拖曳轉為重播跳轉。 */
  protected seekReplay(targetTick: number): void { this.arena()?.seekReplay(targetTick); }

  /** 將劇情視窗的確認交給戰場。 */
  protected advanceStory(): void { this.arena()?.advanceStory(); }

  /** 正式局若有可領獎勵，先顯示選擇視窗。 */
  private waitForStoryReward(): boolean {
    const stage = this.state?.wave.stageId;
    const character = this.character;
    if (!stage || !character || !(storyAdvancement(character, stage) || storyPromotions(character, stage).length || storyWeaponIds(character, stage).length)) return false;
    this.reward.set({ stage, character });
    return true;
  }

  /** 選好職業或武器後，完成目前劇情。 */
  protected chooseStoryReward(choice: StoryRewardChoice): void {
    if (!this.simulator || !this.reward()) return;
    this.rewardChoice = choice;
    this.reward.set(null);
    this.state = this.simulator.completeStory();
    this.syncState();
  }

  /** 顯示故事目標的怪物譯名。 */
  protected translateMonsterName(name: string): string {
    return this.label(name);
  }

  /** 將無盡之塔公告中的頭目 ID 轉成目前語系的名稱。 */
  protected towerAnnouncementArgs(args?: TranslationArgs): TranslationArgs | undefined {
    const id = args?.['name'];
    if (typeof id !== 'string') return args;
    return { ...args, name: this.translateMonsterName(getMonster(id)?.name ?? id) };
  }

  /** 把劇情對話與目標轉成正式頁的顯示資料。 */
  private refreshStory(): void {
    if (!this.story || !this.state) return;
    this.dialogue.set(this.story.dialogue);
    const objective = this.story.objective(this.state.player);
    const target = objective.target;
    const player = this.state.player;
    const directions = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'];
    const angle = target ? Math.atan2(target.y - player.y, target.x - player.x) : undefined;
    this.quest.set({ ...objective, arrow: angle === undefined ? undefined : directions[(Math.round(angle / (Math.PI / 4)) + 8) % 8] });
  }

  /** 同步模擬狀態及介面，並在結算可用時保存結果。 */
  private syncState(immediate = false, painted = false): void {
    const state = this.state;
    if (!state) return;
    if (state.firstRun?.novice && state.summary) {
      if (this.settlementAttempted) return;
      this.settlementAttempted = true;
      void this.router.navigate(['/'], { queryParams: { trial: 'on' }, replaceUrl: true });
      return;
    }
    if (state.firstRun || this.guide()) this.updateGuide(state);
    if (state.firstRun?.novice && isNovicePromotionTime(state.wave.elapsedMs) && state.phase === BattlePhase.Running &&
        !this.careers().length && this.character && !this.hasActiveDropReveal() && !this.arena()?.hasPendingLootPresentation) {
      this.careers.set(careerChoices(this.character));
    }
    const readyToPresent = (painted || immediate) && !this.arena()?.hasPendingLootPresentation && !this.hasActiveDropReveal();
    if (readyToPresent || (!state.pendingPicker && !state.summary)) {
      this.phase.set(state.phase);
      this.picker.set(this.activeReplay() ? null : state.pendingPicker);
    }
    // 樓層公告與換層立即顯示，倒數和分數跟隨 HUD 的更新間隔。
    const tower = state.endless;
    const previous = this.endlessView();
    if (immediate || tower?.floor !== previous?.floor || tower?.announcementKey !== previous?.announcementKey) {
      this.endlessView.set(tower ?? null);
    }
    if (state.summary && !this.settlementAttempted && !this.activeReplay()) {
      this.settlementAttempted = true;
      this.commitResults(readyToPresent);
    } else if (immediate) {
      this.throttleHud(state, true);
    }
    if (readyToPresent && !this.hasActiveDropReveal()) this.showSavedSummary();
    this.canSuspend.set(!this.activeReplay() && this.captureAllowed());
    this.arena()?.syncBattleBgm(state);
  }

  /** 開啟已累積的升級選卡。 */
  protected pressBank(): void {
    const state = this.state;
    if (!this.simulator || !state || !state.player.bankMode || state.phase !== BattlePhase.Running || (state.player.bankedLevels + (state.player.bankedChests ?? 0)) === 0) return;
    this.state = this.simulator.openBankedPicker();
    this.syncState();
  }

  /** 將頁面狀態交給核心檢查，離場和手動存檔使用相同條件。 */
  private captureAllowed(): boolean {
    const state = this.state;
    return !!state && !state.firstRun?.novice && !!this.characterId && canSaveBattle({
      characterId: this.characterId, stage: state.wave.stageId, state: state.phase,
      dead: state.player.dead, settled: this.settled || !!state.summary, story: !!this.story,
      cheated: !!state.cheat, endless: this.stageId === 'endless',
    }, this.activeReplay() ? RunMode.Replay : RunMode.Expedition);
  }

  /** 保存目前戰況。手動離場遇到寫入失敗時顯示提示並留在戰場。 */
  private checkpoint(showError = false): boolean {
    if (!this.simulator || !this.characterId || !this.captureAllowed()) return false;
    try {
      const saved = {
        ...this.simulator.toSnapshot(), runId: this.runSettleId, ...(this.returnHub && { returnHub: this.returnHub }),
      };
      this.runs.suspend(this.characterId, saved);
      if (this.stageId === 'glast_rescue') this.resumedStoryCheckpoint = saved;
      return true;
    } catch {
      if (showError) this.error.set('battle.ui.couldnTSaveTheChanges');
      return false;
    }
  }

  /** 根據同一影格的事件顯示提示與戰利品。 */
  private presentBattleEvents(state: BattleState, events: readonly BattleEvent[]): void {
    const pendingReveals: DropRevealItemView[] = [];
    const story = this.story;
    for (const event of events) {
      if (event.type === 'loot_message' && !this.activeReplay()) {
        this.showLootToast(this.label(event.key, event.args));
      }
      if (event.type === 'chest_insufficient_zeny' && !this.activeReplay()) {
        this.showChestCostNotice(event.have, event.cost);
      }
      if (event.type === 'horde_announce') this.showHordeAnnouncement(event.durationMs);
      if (event.type === 'drop_reveal' && !this.activeReplay()) {
        const gear = event.kind === 'gear' ? state.loot.gear.find(({ uid }) => uid === event.id) : undefined;
        const item = buildDropRevealItemView(
          event, this.manifest, (key, args) => this.label(key, args), this.translate.locale(), gear, this.character?.job,
        );
        this.announceGoalPickup(event);
        if (!story && !state.endless && this.compactDrops()) this.showCompactDrop(item);
        else pendingReveals.push(item);
      }
    }
    if (pendingReveals.length > 0) {
      this.enqueueDropReveals(pendingReveals);
    }
  }

  /** 撿到正在追蹤的卡片或造型時，立刻提示目標達成。討伐類目標只在結算顯示進度。 */
  private announceGoalPickup(event: Extract<BattleEvent, { type: 'drop_reveal' }>): void {
    if (this.stageId === 'endless') return;
    const entry = getWorldEntryForStage(this.stageId, true);
    const goal = entry && this.goalRepo.readAll()[entry.entryId];
    if (!goal || (event.kind !== 'card' && event.kind !== 'gear')) return;
    const picked = event.kind === 'card' ? { kind: 'card' as const, id: event.itemId } : { kind: 'cosmetic' as const, id: event.itemId };
    const nameKey = sameGoal(goal, picked) ? goalNameKey(goal) : undefined;
    if (nameKey) this.showLootToast(this.label('stage.goal.pickupGot', { name: this.label(nameKey) }));
  }

  /** 每次發佈 HUD 時以同一個戰鬥狀態更新 DPS。事件可立即發佈。 */
  private throttleHud(state: BattleState, immediate = false): void {
    state = this.arena()?.lootHudState(state) ?? state;
    const sample = this.panelClock.sample(state, immediate, this.statsOpen(), this.dpsVisible(), this.dpsView().elapsedSec);
    if (!sample) return;
    this.refreshStory();
    const view = this.buildHudView(state);
    this.updateCompactNotices(view, state);
    this.hudView.set(view);
    this.endlessView.set(state.endless ?? null);
    if (sample.stats) this.statView.set(this.buildStatView());
    if (sample.dps) this.dpsView.set(sample.dps);
  }

  /** 依正式局的道具格、劇情完成旗標和待選等級產生提示。切換版型時另建基準。 */
  private updateCompactNotices(view: BattleHudView, state: BattleState): void {
    if (!this.compactHud() || this.activeReplay()) return;
    const current = {
      slots: view.runItemSlotViews ?? [],
      levels: state.player.bankMode ? state.player.bankedLevels : 0,
      finished: this.story?.finished ?? false,
    };
    const previous = this.noticeSnapshot;
    this.noticeSnapshot = current;
    const changes = compactNoticeChanges(previous, current);
    const messages: CompactNotice[] = [];
    if (changes.quest) messages.push({ text: this.label('chat.system.quest') });
    for (const item of changes.items) {
      messages.push({ text: this.label('chat.system.itemCount', { item: this.label(item.nameKey), n: 1 }) });
    }
    if (changes.levels) messages.push({ text: `${this.label('hud.display.levelUps')} ${changes.levels}`, levelReminder: true });
    const levelsChanged = previous?.levels !== current.levels;
    if (messages.length || levelsChanged) this.pendingNotices.update(queue => appendCompactNotices(queue, messages, levelsChanged));
  }

  /** 顯示目前金額與開箱價格。再次觸發時沿用同一列並重啟顯示時間。 */
  private showChestCostNotice(have: number, cost: number): void {
    clearTimeout(this.chestCostNoticeTimer);
    this.chestCostNotice.set({ have, cost });
    this.chestCostNoticeTimer = setTimeout(() => this.chestCostNotice.set(null), 2700);
  }

  /** 重新計時並取代上一則怪潮公告。 */
  private showHordeAnnouncement(durationMs: number): void {
    clearTimeout(this.hordeAnnouncementTimer);
    this.hordeAnnouncement.set(true);
    this.hordeAnnouncementTimer = setTimeout(() => this.hordeAnnouncement.set(false), durationMs);
  }

  /** 固定當次讀取的單局狀態，供 HUD、能力值和選卡共用。 */
  private viewContext(): BattleViewContext {
    return {
      state: this.state, simulator: this.simulator, manifest: this.manifest,
      baseInitConfig: this.baseInitConfig, stageId: this.stageId, translate: this.translate,
      label: (key, args) => this.label(key, args),
    };
  }

  /** 在 HUD 取樣時讀取面板與場景資料。 */
  private buildHudView(state: BattleState): BattleHudView {
    const arena = this.arena();
    const view = buildHudView({
      ...this.viewContext(), mapId: this.mapId, scene: this.scene, story: this.story,
      statsOpen: this.statsOpen(), showDps: this.dpsVisible(), portraitUrl: this.portraitUrl,
      zenyIconUrl: arena?.zenyIconUrl ?? '', minimapUrl: arena?.minimapUrl ?? '',
    }, state);
    return state.firstRun?.novice ? { ...view, jobLabel: 'global.trial.novice' } : view;
  }

  /**
   * 原作 `jC()`：開戰時將角色 idle 正面紙娃娃畫至 96×96 離屏畫布並存為頭像資料網址，
   * 僅渲染一次，避免每幀重繪。
   */
  private async renderHudPortrait(
    manifest: AssetManifest,
    look: CharacterLook,
    parts: PaperdollEquipmentLook,
  ): Promise<void> {
    const arena = this.arena();
    const url = await battlePortraitUrl(manifest, look, parts);
    if (this.destroyed || arena !== this.arena() || !url) return;
    this.portraitUrl = url;
    const state = this.state;
    if (state) this.hudView.set(this.buildHudView(arena?.lootHudState(state) ?? state));
  }

  protected readonly statsOpen = signal(false);
  protected readonly statView = signal<BattleStatWindowView | null>(null);

  /** 讀取目前版型的傷害面板，避免更新未掛載的抽屜。 */
  protected dpsVisible(): boolean {
    return this.compactHud() ? this.activeDrawer() === 'damage' : this.showDps();
  }

  /** 切換唯一的窄版抽屜。模擬器照常步進。 */
  protected toggleDrawer(panel: BattleHudDrawer): void {
    this.hudRef?.closeMenu();
    if (this.activeDrawer() === panel) {
      this.closeDrawer();
      return;
    }
    this.activeDrawer.set(panel);
    this.setStatsOpen(panel === 'stats');
    if (this.state && panel === 'damage') this.throttleHud(this.state, true);
  }

  /** 關閉道具抽屜時回焦至底部按鈕。其他抽屜僅在焦點位於抽屜內時回焦。 */
  protected closeDrawer(): void {
    const panel = this.activeDrawer();
    if (!panel) return;
    const focusInDrawer = this.document.activeElement?.closest('#battle-hud-drawer');
    this.activeDrawer.set(null);
    this.setStatsOpen(false);
    if (panel === 'items' || focusInDrawer) {
      this.document.querySelector<HTMLElement>(panel === 'map' ? '.hud-quick-map' : '.hud-menu-toggle')?.focus();
    }
  }

  /** 開關角色視窗；開啟時才向模擬器讀取最新分項。 */
  protected toggleStatsWindow(): void {
    if (this.compactHud()) this.toggleDrawer('stats');
    else this.setStatsOpen(!this.statsOpen());
  }

  /** 同步角色資訊面板的可見狀態與取樣時鐘。 */
  private setStatsOpen(next: boolean): void {
    this.statsOpen.set(next);
    if (next) this.panelClock.markStatsRead();
    this.statView.set(next ? this.buildStatView() : null);
  }

  /** 關閉角色資訊視窗（右上角 ×、Esc 或再按一次 C）。 */
  protected closeStatsWindow(): void {
    if (this.activeDrawer() === 'stats') this.closeDrawer();
    else this.setStatsOpen(false);
  }

  /** 只在面板開啟且需要更新時讀取能力值分項。 */
  private buildStatView(): BattleStatWindowView | null {
    return buildStatView(this.viewContext());
  }

  /** K 鍵切換 DPS 面板，並記住狀態（原作 `toggle`）。 */
  protected toggleDps(): void {
    if (this.compactHud()) {
      this.toggleDrawer('damage');
      return;
    }
    const next = dpsToggleNext(this.showDps());
    this.showDps.set(next);
    if (next && this.state) this.throttleHud(this.state, true);
    try {
      this.storage.write(DPS_OPEN_KEY, dpsMemoryValue(next));
    } catch {
      // 記憶失敗不影響本局切換。
    }
  }

  /** 戰鬥閒置時預先建立一次隱藏選單，暖身首次開啟的縮放版面與素材解碼。 */
  private schedulePickerWarmup(): void {
    if (this.pickerWarmupScheduled || typeof requestIdleCallback !== 'function') return;
    const arena = this.arena();
    this.pickerWarmupScheduled = true;
    requestIdleCallback(() => {
      if (this.destroyed || this.arena() !== arena || this.picker()) return;
      const view = buildWarmupPickerView(this.viewContext());
      if (!view) return;
      this.pickerWarmupView.set(view);
      // 保留一瞬間讓 Angular 建立 DOM、觸發縮放版面與圖示／光暈紋理載入，再移除隱藏副本。
      setTimeout(() => {
        if (this.destroyed || this.arena() !== arena) return;
        this.pickerWarmupView.set(null);
        this.pickerWarmupDone = true;
      }, 400);
    }, { timeout: 2500 });
  }

  /** 只在選卡面板開啟時預覽可選效果。 */
  protected pickerView(): PickerView | null {
    const picker = this.picker();
    return picker ? pickerView(this.viewContext(), picker) : null;
  }

  /** 將玩家選擇交給模擬器。塔內的手動選擇另保留供重播。 */
  protected choosePicker(index: number): void {
    if (!this.simulator) return;
    this.arena()?.recordChoice(index);
    const before = this.state?.player.skills;
    this.state = this.simulator.choosePickerOption(index);
    if (before && !this.activeReplay()) {
      for (const skill of this.state.player.skills) {
        if (!before.some(entry => entry.id === skill.id)) {
          this.chat.system('chat.system.skill', { skill: battleChatSkill(this.translate, skill.id) });
        }
      }
    }
    this.picker.set(this.state.pendingPicker);
  }

  /** 切換暫停。進入暫停時先發佈停止步進當下的 HUD 與 DPS。 */
  protected togglePause(): void {
    if (!this.simulator || !this.state || this.story?.dialogue || this.state.summary) return;
    this.hudRef?.closeMenu();
    const wasPaused = this.state.phase === BattlePhase.Paused;
    this.state = this.simulator.setPaused(!wasPaused);
    if (!wasPaused && this.state.phase === BattlePhase.Paused) {
      this.closeDrawer();
      this.throttleHud(this.state, true);
    }
    this.phase.set(this.state.phase);
  }

  /** 從暫停選單切回單局。 */
  protected resume(): void {
    this.togglePause();
  }

  /** 開啟設定並暫停畫布的輸入收集。 */
  protected openOptions(): void {
    this.arena()?.setInputEnabled(false);
    this.showOptions.set(true);
  }

  /** 關閉設定。若戰利品視窗仍在使用，等其關閉後恢復輸入。 */
  protected closeOptions(): void {
    this.showOptions.set(false);
    if (!this.hasActiveDropReveal()) {
      this.arena()?.setInputEnabled(true);
    }
  }

  /** 判斷掉落展示是否仍在攔截輸入。 */
  protected hasActiveDropReveal(): boolean {
    return this.reveals.active();
  }

  /** 以稀有度提示確認已取得的物品，每局同時至多顯示四筆。 */
  private showCompactDrop(item: DropRevealItemView): void {
    this.showLootToast(item.name ?? this.label(item.nameKey), getRarityByIndex(item.quality).cls);
  }

  /** 顯示原作戰利品提示，同時保留至多四筆並在離開戰鬥時清除。 */
  private showLootToast(text: string, tone?: ReturnType<typeof getRarityByIndex>['cls']): void {
    const id = this.overlay.showToast({ text, tone, durationMs: 2700 });
    this.lootToastIds.push(id);
    if (this.lootToastIds.length > 4) this.overlay.dismissToast(this.lootToastIds.shift()!);
  }

  /** 在待看的戰利品後加入同一影格的展示，並暫停輸入。 */
  private enqueueDropReveals(items: readonly DropRevealItemView[]): void {
    if (this.reveals.enqueue(items)) {
      this.arena()?.setInputEnabled(false);
    }
  }

  /** 移除已確認的戰利品，依目前面板或結算狀態恢復場次。 */
  protected onDropRevealDismissed(id: DropRevealItemView['id']): void {
    this.reveals.dismiss(id);
    if (this.hasActiveDropReveal()) return;
    if (!this.showOptions() && !this.state?.summary) {
      this.arena()?.setInputEnabled(true);
    }
    if (this.state?.summary) {
      this.syncState();
    }
  }

  /** 要求模擬器結束單局並立即同步結果。 */
  protected abortRun(): void {
    if (!this.simulator) return;
    this.simulator.abort();
    this.state = this.simulator.getState();
    this.syncState();
  }

  /** 確認結算已保存才返回出發據點。 */
  protected confirmSummary(): void {
    if (!this.settled && !this.commitResults()) return;
    if (this.guide() && this.characterId) firstRunTrial?.rewardFor.set(this.characterId);
    this.backToTown();
  }

  /** 結算畫面按鈕使用的首領名稱。沒有快照時為 null。 */
  protected practiceBossName(): string | null {
    const name = this.bossPractice.capture()?.bossName;
    return name ? this.translate.translate(name) : null;
  }

  /** 先保存正式結算，再以首領登場的快照進入無獎勵練習。 */
  protected startBossPractice(): void {
    if (!this.bossPractice.capture()) return;
    if (!this.settled && !this.commitResults()) return;
    void this.router.navigate(['/boss-practice']);
  }

  /** 結算存檔後，以同一角色與關卡立刻再出發；換一個查詢值讓頁面重建場次。 */
  protected runAgain(): void {
    if (!this.settled && !this.commitResults()) return;
    if (!this.characterId) return;
    void this.router.navigate(['/battle'], {
      queryParams: {
        characterId: this.characterId, stageId: this.stageId,
        ...(this.returnHub && { returnHub: this.returnHub }), again: Date.now(),
      },
    });
  }

  /** 結算存檔後回到出發據點，由玩家在該處調整技能、裝備與難度。 */
  protected adjustSetup(): void {
    this.confirmSummary();
  }

  /** 本局結算後能否提供「再次遠征」：只限一般遠征，排除無盡之塔、劇情與重播。 */
  protected canRerun(): boolean {
    return this.stageId !== 'endless' && !this.story && !this.activeReplay();
  }

  /** 原作 go-floor-next：結算存檔後以同角色、floor=n 重新進入樓層模式。 */
  protected continueTowerFloor(floor: number): void {
    if (!this.settled && !this.commitResults()) return;
    if (!this.characterId) return;
    void this.router.navigate(['/battle'], {
      queryParams: towerContinueQueryParams(this.characterId, floor),
    });
  }

  /** 要求模擬器重抽目前選項。 */
  protected rerollPicker(): void {
    if (!this.simulator) return;
    this.state = this.simulator.rerollPicker();
    this.picker.set(this.state.pendingPicker);
  }

  /** 排除指定選項並同步剩餘選項。 */
  protected banishPicker(index: number): void {
    if (!this.simulator) return;
    this.state = this.simulator.banishPickerOption(index);
    this.picker.set(this.state.pendingPicker);
  }

  /** 重抽指定卡片並刷新選單。 */
  protected rerollCardPicker(index: number): void {
    if (!this.simulator) return;
    this.state = this.simulator.rerollCard(index);
    this.picker.set(this.state.pendingPicker);
  }

  /** 排除本次指定的強化選項。 */
  protected banishUpgradePicker(index: number): void {
    if (!this.simulator) return;
    this.state = this.simulator.banishUpgrade(index);
    this.picker.set(this.state.pendingPicker);
  }

  /** 將指定選項設為選卡焦點。 */
  protected focusPicker(index: number): void {
    if (!this.simulator) return;
    this.state = this.simulator.focusPickerOption(index);
    this.picker.set(this.state.pendingPicker);
  }

  /** 讓選卡視窗與快捷面板使用同一個自動選卡設定。 */
  protected autoSelectSkills(value = true): void {
    if (!this.simulator) return;
    this.state = this.simulator.setAutoSelectSkills(value);
    this.syncState();
    this.checkpoint();
  }

  /** 讓選卡視窗與快捷面板使用同一個自動寶箱設定。 */
  protected autoSelectChests(value = true): void {
    if (!this.simulator) return;
    this.state = this.simulator.setAutoSelectChests(value);
    this.syncState();
    this.checkpoint();
  }

  /** 判斷塔樓退出時是否應保留目前樓層。 */
  protected floorMode(): boolean {
    return this.towerFloorMode;
  }

  /** 判斷本局是否已使用塔樓暫存機會。 */
  protected towerSaveUsed(): boolean {
    return this.towerSaveUsedFlag;
  }

  /** 從存檔讀取結算後的角色，交給結算畫面計算差值。 */
  private toSummaryView(s: BattleSummary | null, convertedKafra?: number, goal?: GoalChange): PauseSummaryView | null {
    if (!s) return null;
    const character = this.character;
    const after = character ? this.characters.read().find(c => c.id === character.id) : undefined;
    return toSummaryView({
      character, after, manifest: this.manifest, baseInitConfig: this.baseInitConfig,
      translate: this.translate, label: (key, args) => this.label(key, args),
    }, s, convertedKafra, buildGoalLines(goal, (key, args) => this.label(key, args)));
  }

  /** 存檔成功後離場，失敗時留在本局。 */
  protected suspendRun(): void {
    if (!this.checkpoint(true)) return;
    this.settled = true;
    this.backToTown();
  }

  /** 結算、離開或存檔離開時，返回本局的出發據點。 */
  protected backToTown(): void {
    this.backToTownWithResumeFailure(null);
  }

  /**
   * 續玩失敗時回到廣場，並帶上失敗原因讓廣場顯示說明。
   * 沒有原因時等同一般返回，避免覆蓋其他流程既有的提示。
   */
  private backToTownWithResumeFailure(reason: 'unreadable' | 'missing' | 'blocked' | 'boss-expired' | 'boss-newer' | null): void {
    void this.router.navigate(['/town'], {
      queryParams: {
        characterId: this.characterId,
        ...(this.returnHub && { hub: this.returnHub }),
        ...(reason && { resumeFailed: reason }),
      },
    });
  }

  /** 重新載入目前關卡與必要素材。 */
  protected retryLoad(): void {
    window.location.reload();
  }

  /** 重新嘗試尚未成功保存的結算。 */
  protected retrySettlement(): void {
    this.commitResults();
  }

  /** 保存戰利品與重播。掉落仍在呈現時，先保存可離場的結算結果。 */
  private commitResults(show = true): boolean {
    const summary = this.state?.summary;
    if (!summary || !this.characterId || this.activeReplay()) return false;
    if (this.settled) return true;
    try {
      const savedAchievements = () => normalizeAchievements(
        readProgressValue(this.storage, ACHIEVEMENT_STORAGE_KEY) as Partial<AchievementProgress> | undefined,
        this.characters.read().map(normalizeCharacter),
      );
      const entry = this.stageId ? getWorldEntryForStage(this.stageId, true) : undefined;
      const trackedGoal = entry && !summary.cheat ? this.goalRepo.readAll()[entry.entryId] : undefined;
      const goalBefore = trackedGoal ? this.goalRepo.account() : undefined;
      const achievementsBefore = summary.cheat ? [] : completedAchievements(savedAchievements());
      const convertedKafra = this.runs.settle(this.characterId, {
        ...battleRewards(summary, this.story?.finished ? summary.stageId : undefined),
        settleId: this.runSettleId,
        ...(this.state?.affixPoolRules && { affixPoolRules: this.state.affixPoolRules }),
        ...(this.state?.affixTierRules && { affixTierRules: 1 as const }),
        ...(this.state?.gearEffectRules && { gearEffectRules: this.state.gearEffectRules }),
        storyChoice: this.rewardChoice,
        cheated: !!summary.cheat,
      }, shouldConsumeSnapshot(
        !!this.story, this.resumedStoryCheckpoint,
        this.resumedStoryCheckpoint ? this.runs.read(this.characterId) : undefined,
      ));
      if (!summary.cheat) {
        for (const achievement of completedAchievements(savedAchievements())) {
          if (!achievementsBefore.some(row => row.id === achievement.id)) {
            const args = achievementArgs(achievement, key => this.label(key),
              id => this.translateMonsterName(getMonster(id)?.name ?? id));
            this.chat.system('chat.system.achievement', { name: this.label(achievement.name, args) });
          }
        }
        if (this.story?.finished) this.chat.system('chat.system.quest');
      }
      const replay = this.arena()?.finishedReplay();
      if (replay) {
        try {
          saveLocalTowerReplay(this.storage, replay);
        } catch {
          // 本機重播儲存失敗不影響結算。
        }
      }
      this.settled = true;
      this.failedSettlement.set(false);
      this.error.set(undefined);
      const goalChange = entry && trackedGoal && goalBefore
        ? goalRunChange(entry, trackedGoal, true, goalBefore, this.goalRepo.account()) : undefined;
      this.savedSummary = this.toSummaryView(summary, convertedKafra, goalChange);
      if (show) this.showSavedSummary();
      return true;
    } catch {
      this.failedSettlement.set(true);
      this.error.set('battle.ui.couldnTSaveTheChanges');
      return false;
    }
  }

  /** 等最後一件戰利品呈現完畢，再顯示已保存的結算。 */
  private showSavedSummary(): void {
    if (!this.savedSummary) return;
    window.dispatchEvent(new Event('ro-close-tooltips'));
    this.summary.set(this.savedSummary);
    this.savedSummary = null;
  }
}
