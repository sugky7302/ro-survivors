import { type NgZone, signal } from '@angular/core';

import { type Character, hasHunterFalcon } from '@game/characters';
import { MONSTER_SUBSTITUTE_SOUND_IDS, MonsterTier } from '@game/monsters';
import { petSpriteId } from '@game/inventory';
import { type PlayerPreferences, resolveFpsLimit } from '@web/adapters/player-settings';
import type { RunSnapshotV1 } from '@game';
import {
  type LocalTowerReplay, type TowerDemoSpeed, type TowerSpeed, type BattleInitConfig, type BattleInput,
  type BattleSimulator, runBattleSteps, RANGED_ATTACK_SOUNDS, resolveStageScript, arenaVersionRules,
  startExpedition, checkpointDue, captureBossPractice, type BossPracticeCapture, TowerPlayback, TowerRecorder, resolveStageStory,
} from '@game/stages';
import { buildPaperdollLook } from '@web/adapters/manage-cosmetics';
import type { MenuAudio } from '@web/adapters/settings';
import {
  fetchAssetManifest, resolveManifestMapUrl, resolveManifestIconUrl, resolveManifestSoundUrl,
  type AssetManifest,
} from '@web/adapters/assets';
import {
  type PaperdollEquipmentLook, CELL_SIZE, ICE_PRISON_PRESENTATION_MS, WIZARD_VISUAL_SOUNDS, criticalMonsterHitTier, hasPlayerImpact, BattleInterpolation,
  interpolateStoryFrame,
} from '@renderer';
import type { BgmId, GameAudio } from '@web/adapters/audio';
import { GameSessionDriver, SessionEvents, type TickState } from '@web/adapters/game-session';
import { InputRouter } from '@web/adapters/input';
import { ORBIT_CAMERA, type Point as Point2 } from '@engine';
import type { TranslateService, Translator } from '@web/adapters/locale';
import type { WalkGrid } from '@engine';
import {
  ASSASSIN_IMPACT_SFX, isAssassinImpactSound, CumulativeHitPitch, criticalHitSoundUrls, MONSTER_FUSE_SOUNDS,
  playBattleAudio, resolveBattleBgmTrack, ROOM_ROD_CAST_SFX, ROOM_SWORD_HIT_SOUND, TALENT_IMPACT_SFX,
} from '@web/adapters/audio/battle';
import { createBattleScene, type BattleScene } from './lib/battle-visuals';
import type { BattleSceneDamageNumberOptions, MeleeContactPose } from '@renderer';
import {
  canBattleClickMove, computeBattleClickPath, findClickWarp, resolveBattleMoveInput,
  type BattleClickBounds,
} from '@game';
import { BattlePhase, legacyMeleeFeedback, meleeContacts, meleeDamageTargets, type BattleEvent, type BattleState } from '@game';
import type { StoryFrame } from '@game/presentation';
import type { StoryController, StoryCommand, StoryMap } from '@game/stages';
import { stageRegistry } from './stages/registry';
import { MeleeContactTimeline } from './lib/melee-contact-timeline';
import { BattleLootPresentation } from './lib/battle-loot-presentation';

const SIMULATION_HZ = 60;
const STEP_MS = 1000 / SIMULATION_HZ;

/** 正式頁提供已驗證的入場資料。只有續玩或重播需要恢復規則。 */
export interface BattleArenaMountOptions {
  readonly config: BattleInitConfig;
  readonly snapshot?: RunSnapshotV1;
  readonly replay?: LocalTowerReplay;
  readonly debugEvents: boolean;
  readonly damageNumbers: BattleSceneDamageNumberOptions;
  /** 只供隔離開發路由在續玩後、準備畫面前配置場景。 */
  readonly prepareTrialBattle?: (simulator: BattleSimulator, isWalkable: (x: number, y: number) => boolean) => void;
}

/** 頁面提供視窗狀態，並處理每一步和影格的外部副作用。 */
export interface BattleArenaHooks {
  /** 回傳暫停步進的頁面狀態。 */
  readOverlays(): {
    readonly reward: boolean;
    readonly dropReveal: boolean;
    readonly compactDrops: boolean;
    readonly options: boolean;
    readonly picker: boolean;
  };
  /** 由頁面協調暫停面板與角色資訊視窗。 */
  requestPause(): void;
  /** 推進後發佈狀態。跳轉時立即更新計時與面板，避免顯示跳轉前的戰況。 */
  onState(immediate?: boolean): void;
  /** 劇情進度有變動時重建目標及對話。 */
  onStory(): void;
  /** 如需顯示獎勵介面便回傳 true，由頁面稍後完成劇情。 */
  waitForStoryReward(): boolean;
  /** 按模擬順序交付這個影格的戰鬥聊天事件。 */
  onBattleEvents(events: readonly BattleEvent[]): void;
  /** 交付本影格事件，供頁面顯示公告與戰利品。 */
  onPresentationEvents(state: BattleState, events: readonly BattleEvent[]): void;
  /** 呈現批次已交付。已吸取的獎勵可立即更新 HUD。 */
  onPaint(state: BattleState, updateRewards?: boolean): void;
  /** 每十秒或頁面暫停時，要求頁面保存有效局。 */
  onCheckpoint(): void;
  /** 首領剛登場時提供練習快照。只有一般遠征會呼叫，每局最多一次。 */
  onBossArrive?(capture: BossPracticeCapture): void;
  /** 遮蔽頁籤時讓頁面保存場次並套用暫停偏好。 */
  onHide(): void;
  /** 角色素材可用後，讓頁面建立 HUD 頭像。 */
  onAppearance(manifest: AssetManifest, character: Character, parts: PaperdollEquipmentLook): void;
  /** 更新場景前，等待正式頁所用的語系領域。 */
  prepareTranslations(): Promise<unknown>;
}

/** 找出隨接觸畫面交付的樣板音效，避免同一事件提早播放。 */
function isPaintedTalentSound(event: BattleEvent): boolean {
  return event.type === 'sfx' && (event.sound === 'talentIcePrisonImpact' ||
    event.sound === 'talentTridentImpact' || event.sound === 'talentIronwallImpact');
}

/** 宿主所持有的 WebGL 畫布、疊層與提示節點。 */
export interface BattleArenaCanvasElements {
  readonly canvas: HTMLCanvasElement;
  readonly monsterHpCanvas: HTMLCanvasElement;
  readonly multiCastNotice: HTMLElement;
}

/** 將目前語系的翻譯函式接給戰鬥場景。 */
export function bindBattleSceneTranslator(
  target: { translator: Translator },
  translate: Pick<TranslateService, 'translate'>,
): void {
  target.translator = (key, args) => translate.translate(key, args);
}

/** 一局戰鬥的畫布與執行期。掛載、輸入與釋放都由場景宿主負責。 */
export class BattleArenaSession {
  private readonly events = new SessionEvents();
  private readonly melee = new MeleeContactTimeline();
  private readonly loot = new BattleLootPresentation();

  /** 若拾取結果仍在呈現，選卡與結算先保留戰鬥畫面。 */
  get hasPendingLootPresentation(): boolean { return this.loot.hasPendingReward; }

  /** 讀取已完成吸取的 HUD 資料，供暫停等即時更新使用。 */
  lootHudState(state: BattleState): BattleState { return this.loot.hudState(state); }
  private readonly pendingAssassinContacts: { readonly atMs: number; readonly events: readonly BattleEvent[] }[] = [];
  private readonly pendingIceContacts: { readonly atMs: number; readonly events: readonly BattleEvent[] }[] = [];
  private readonly driver = new GameSessionDriver();
  private readonly interpolation = new BattleInterpolation();
  private readonly cumulativeHitPitch = new CumulativeHitPitch();

  readonly visible = signal(false);
  readonly activeReplay = signal<LocalTowerReplay | null>(null);
  readonly replayTick = signal(0);
  readonly replayPlaying = signal(true);
  readonly replaySpeed = signal<TowerDemoSpeed>(1);
  readonly towerSpeed = signal<TowerSpeed>(1);

  simulator: BattleSimulator | null = null;
  state: BattleState | null = null;
  scene: BattleScene | null = null;
  story?: StoryController;
  manifest: AssetManifest | null = null;
  baseInitConfig: BattleInitConfig | null = null;
  mapId = '';
  minimapUrl = '';
  zenyIconUrl = '';
  private input: InputRouter | null = null;
  private walkGrid: WalkGrid | null = null;
  private clickBounds: BattleClickBounds | null = null;
  private clickPath: Point2[] | null = null;
  private clickAfterWarp?: Point2;
  private cheatStepCarry = 0;
  private lastCheckpoint = 0;
  private bossCaptured = false;
  private currentBgm: BgmId | null = null;
  private playback?: TowerPlayback;
  private readonly recorder?: TowerRecorder;
  private readonly recordSeed: number;
  private previousBattleState?: BattleState;
  private previousStoryFrame?: StoryFrame;
  private renderAlpha = 1;
  private presentationPaused = false;

  /** 建立一個掛載。準備資源請呼叫 mount，換局請先 dispose。 */
  constructor(
    private readonly elements: BattleArenaCanvasElements,
    private readonly options: BattleArenaMountOptions,
    private readonly hooks: BattleArenaHooks,
    private readonly zone: Pick<NgZone, 'run' | 'runOutsideAngular'>,
    private readonly battleSfx: GameAudio,
    private readonly audio: MenuAudio,
    private readonly preferences: () => PlayerPreferences,
    private readonly translate: Pick<TranslateService, 'translate'>,
  ) {
    this.activeReplay.set(options.replay ?? null);
    this.recordSeed = options.replay?.seed ?? options.config.seed ?? ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0);
    if (!options.replay && options.config.stageId === 'endless') {
      this.recorder = new TowerRecorder(this.recordSeed, Date.now(), SIMULATION_HZ);
    }
  }

  /** 回報執行中的關卡 ID。 */
  private get stageId(): string {
    return this.options.config.stageId;
  }

  /** 把當前畫面設定交給已建立的場景及排程器。 */
  applyPreferences(): void {
    const prefs = this.preferences();
    this.driver.setFpsLimit(resolveFpsLimit(prefs));
    this.scene?.applyDisplaySettings(prefs);
  }

  /** 暫停或恢復 Options 與戰利品視窗的輸入監聽。 */
  setInputEnabled(enabled: boolean): void {
    this.driver.setInputEnabled(enabled);
  }

  /** 交還鍵盤給聊天視窗並結束目前的點地移動。 */
  clearMovement(): void {
    this.input?.clearKeyboard();
    this.clickPath = [];
    this.clickAfterWarp = undefined;
  }

  /** 取消舊載入並釋放本局監聽、固定步與 WebGL 資源。 */
  dispose(options?: { readonly releaseContext?: boolean }): void {
    if (this.driver.signal.aborted) return;
    this.driver.dispose();
    this.events.clear();
    this.melee.clear();
    this.loot.clear();
    this.pendingIceContacts.length = 0;
    this.pendingAssassinContacts.length = 0;
    this.battleSfx.resetSfx();
    this.input = null;
    this.scene?.dispose(options);
    this.scene = null;
    this.audio.stop();
    this.visible.set(false);
  }

  /** 載入同源地圖及場景資源，初始化模擬後才安裝輸入與固定步。 */
  async mount(): Promise<void> {
    const { config, snapshot, replay } = this.options;
    const stageId = config.stageId;
    const document = this.elements.canvas.ownerDocument;
    if (!this.driver.mount(document, () => {
      if (!config.training) this.hooks.onCheckpoint();
    }, () => this.hooks.onHide())) return;
    const manifest = await fetchAssetManifest();
    if (this.driver.signal.aborted) return;
    this.manifest = manifest;
    const job = config.character.promotion ?? config.character.job;
    const officialWizard = config.officialTalents && job === 'wizard';
    const officialImpacts = config.officialTalents && (job === 'assassin' ? [
      TALENT_IMPACT_SFX.talentCrossSonicImpact, TALENT_IMPACT_SFX.talentCrossSonicFinale,
      TALENT_IMPACT_SFX.talentVenomFangsImpact, TALENT_IMPACT_SFX.talentRedShadowImpact,
    ] : job === 'knight' ? [TALENT_IMPACT_SFX.talentGunpowderImpact,
      TALENT_IMPACT_SFX.talentTridentImpact, TALENT_IMPACT_SFX.talentIronwallImpact]
      : officialWizard ? [TALENT_IMPACT_SFX.talentIcePrisonImpact, ...Object.values(WIZARD_VISUAL_SOUNDS)] : []);
    if (officialImpacts) for (const url of officialImpacts) this.battleSfx.prepareTrialImpact(url);
    const talentImpact = config.assassinTrial ? TALENT_IMPACT_SFX[ASSASSIN_IMPACT_SFX[config.assassinTrial]] :
      config.gunpowderBashTrial ? TALENT_IMPACT_SFX.talentGunpowderImpact :
      config.wizardTalentsTrial === 'icePrison' ? TALENT_IMPACT_SFX.talentIcePrisonImpact :
      config.knightTalentTrial === 'trident' ? TALENT_IMPACT_SFX.talentTridentImpact :
      config.knightTalentTrial === 'ironwall' ? TALENT_IMPACT_SFX.talentIronwallImpact : undefined;
    if (talentImpact) this.battleSfx.prepareTrialImpact(talentImpact);
    if (config.assassinTrial === 'cross_sonic') this.battleSfx.prepareTrialImpact(TALENT_IMPACT_SFX.talentCrossSonicFinale);
    const wizardSounds = config.wizardTalentsTrial === 'thunderIceNeedle'
      ? [WIZARD_VISUAL_SOUNDS.needleIce, WIZARD_VISUAL_SOUNDS.needleThunder]
      : config.wizardTalentsTrial === 'doublePageChant' ? [WIZARD_VISUAL_SOUNDS.pageFlip, WIZARD_VISUAL_SOUNDS.pageCast] : [];
    for (const sound of wizardSounds) this.battleSfx.prepareTrialImpact(sound);
    if (config.roomTrial && (job === 'mage' || job === 'swordsman')) {
      const sound = job === 'swordsman' ? ROOM_SWORD_HIT_SOUND : ROOM_ROD_CAST_SFX.sound;
      const url = resolveManifestSoundUrl(manifest, sound);
      if (url) this.battleSfx.prepareTrialImpact(url);
    }
    for (const url of criticalHitSoundUrls(manifest)) this.battleSfx.preloadSfx(url);
    const battleSounds = new Set([
      ROOM_SWORD_HIT_SOUND, 'ef_hit2', 'attack_dagger',
      ...Object.values(RANGED_ATTACK_SOUNDS), ...Object.values(MONSTER_FUSE_SOUNDS), ...MONSTER_SUBSTITUTE_SOUND_IDS,
    ]);
    for (const sound of battleSounds) {
      const url = resolveManifestSoundUrl(manifest, sound);
      if (url) this.battleSfx.preloadSfx(url);
    }
    const expandedContent = config.expandedContent;
    const rules = arenaVersionRules(replay, snapshot);
    const { stageMixPoolRules, nativeEncounterRules, monsterScalingRules, stageRampRules } = rules;
    // 追加挑戰名單只影響特殊副本的生成內容，這裡只需要地圖與波次骨架。
    const script = resolveStageScript(stageId, expandedContent, stageMixPoolRules, monsterScalingRules, stageRampRules,
      false, nativeEncounterRules);
    const stageModule = stageRegistry.resolve(stageId);
    const stageStory = resolveStageStory(stageId);
    const mapId = stageStory?.mapId ?? script.mapId;
    this.mapId = mapId;
    const mapUrl = resolveManifestMapUrl(manifest, mapId);
    this.minimapUrl = mapUrl ? mapUrl.replace(/map\.json$/, 'minimap.png') : '';
    this.zenyIconUrl = resolveManifestIconUrl(manifest, 'zeny') ?? '';
    let map: StoryMap | undefined;
    if (mapUrl) {
      const response = await fetch(mapUrl, { signal: this.driver.signal });
      if (response.ok) {
        map = (await response.json()) as StoryMap;
        if (this.driver.signal.aborted) return;
      } else if (stageStory) {
        throw new Error('Missing story map');
      }
    } else if (stageStory) {
      throw new Error('Missing story terrain');
    }
    if (!map && script.spawnCell) throw new Error('無法載入遠征地形');
    if (this.driver.signal.aborted) return;
    const canvas = this.elements.canvas;
    const size = map ? { width: map.width * CELL_SIZE, height: map.height * CELL_SIZE } : undefined;
    const scene = createBattleScene(
      () => this.preferences().fxQuality,
      canvas, manifest, mapId, this.options.damageNumbers, size, undefined,
      this.elements.monsterHpCanvas, this.elements.multiCastNotice,
    );
    if (officialWizard || config.wizardTalentsTrial === 'icePrison' || config.wizardTalentsTrial === 'thunderIceNeedle') scene.preloadIcePrison();
    if (officialWizard || config.wizardTalentsTrial === 'doublePageChant') scene.preloadDoublePage();
    scene.playNativeMonsterSound = (sound) => {
      if (this.driver.signal.aborted || this.battleSfx.muted) return;
      const url = resolveManifestSoundUrl(manifest, sound);
      if (url) void this.battleSfx.playSfx(url, { volume: 0.3, limit: 3 }).catch(() => undefined);
    };
    scene.mountStageView(stageModule?.view);
    bindBattleSceneTranslator(scene, this.translate);
    this.scene = scene;
    scene.applyDisplaySettings(this.preferences());
    scene.resize(canvas.clientWidth || 1280, canvas.clientHeight || 800);
    if (map) await scene.ready;
    if (this.driver.signal.aborted) return;
    // 可行走格直接取 terrain 已載入的 collision（含 origin 偏移），不重複下載。
    this.walkGrid = scene.walkGrid();
    if (size) this.clickBounds = { x0: 0, y0: 0, x1: size.width, y1: size.height };
    if (map) this.story = stageStory?.create(map, (x, y) => scene.isWalkable(x, y), this.walkGrid, config.character);
    const story = this.story;
    const walkCells = this.walkGrid ? {
      cellSize: this.walkGrid.cellSize, originX: this.walkGrid.originX, originY: this.walkGrid.originY,
    } : undefined;
    const fieldBounds = !story && size && stageId !== 'endless' ? {
      width: size.width,
      height: size.height,
      spawnX: script.spawnCell ? (script.spawnCell[0] + 0.5) * CELL_SIZE / 2 : size.width / 2,
      spawnY: script.spawnCell ? (script.spawnCell[1] + 0.5) * CELL_SIZE / 2 : size.height / 2,
      isWalkable: (x: number, y: number) => scene.isWalkable(x, y),
      walkCells,
      walkGrid: this.walkGrid ?? undefined,
    } : undefined;
    const { base, simulator, state: initialState } = startExpedition(config, {
      seed: this.recordSeed, debugEvents: this.options.debugEvents, story, fieldBounds, replay,
      walkGrid: this.walkGrid, isWalkable: (x, y) => scene.isWalkable(x, y),
    }, snapshot);
    this.baseInitConfig = base;
    this.simulator = simulator;
    const prepareTrialBattle = this.options.prepareTrialBattle;
    prepareTrialBattle?.(simulator, (x, y) => scene.isWalkable(x, y));
    this.state = prepareTrialBattle ? simulator.getState() : initialState;
    this.loot.frame(this.state, [], [], 0);
    if (replay) this.playback = new TowerPlayback(replay, simulator, base, initialState);
    this.lastCheckpoint = this.state.wave.elapsedMs;
    if (story) this.events.captureStoryStep(simulator, story);
    this.hooks.onState();
    this.refreshStory();
    const parts = buildPaperdollLook(manifest, config.character, config.stash.inventory, config.wornCosmetics ?? {});
    const pet = config.character.pet && config.pets ? petSpriteId(config.pets, config.character.pet) : undefined;
    const state = this.state;
    const theme = state.endless?.themeId;
    await Promise.all([
      scene.setPlayerLook(config.character.look, parts, pet, hasHunterFalcon(config.character)),
      scene.prepareMonsters(state),
      config.assassinTrial || config.officialTalents && job === 'assassin' ? scene.preloadAssassinTalents() : undefined,
      this.hooks.prepareTranslations(),
      theme ? scene.setTerrainTheme(theme).catch(() => undefined) : undefined,
    ]);
    if (this.driver.signal.aborted || this.scene !== scene) return;
    if (config.knightTalentTrial === 'ironwall' || config.officialTalents && job === 'knight') scene.preloadIronwall(state);
    if (config.knightTalentTrial === 'trident' || config.officialTalents && job === 'knight') scene.preloadTrident(state);
    scene.render(state, [], this.story?.frame, { deltaMs: 0, speed: 1 });
    this.visible.set(true);
    this.hooks.onAppearance(manifest, config.character, parts);

    const input = new InputRouter(canvas, {
      gamepadEnabled: true,
      onPoint: (x, y) => {
        const ground = this.scene?.pickGround(x, y);
        if (ground) this.moveTo(ground.x, ground.y);
      },
    });
    this.input = input;
    this.zone.runOutsideAngular(() => {
      this.driver.start(input, {
        fixedStepMs: STEP_MS,
        onUpdate: () => this.advanceFixedStep(),
        onRender: (tick) => this.render(tick),
      }, resolveFpsLimit(this.preferences()));
    });
  }

  /** 存活且允許移動時，使用當前房間的行走格尋路。一般關卡沿用場景地形與劇情傳送點。 */
  moveTo(x: number, y: number): void {
    if (!this.state) return;
    if (!canBattleClickMove(
      this.state.phase,
      this.state.player.dead,
      this.hooks.readOverlays().reward,
      this.hooks.readOverlays().dropReveal,
      this.story?.dialogue !== undefined,
    )) return;
    const roomMap = this.state.roomCombat && this.state.mapBounds;
    const bounds = roomMap ? { x0: 0, y0: 0, x1: roomMap.width, y1: roomMap.height } : this.clickBounds;
    const grid = roomMap ? roomMap.walkGrid ?? null : this.walkGrid;
    if (!bounds) return;
    const target = { x, y };
    const player = this.state.player;
    this.clickAfterWarp = undefined;
    this.clickPath = computeBattleClickPath(grid, bounds, player, target);
    if (this.clickPath || !grid) return;
    const warps = this.story?.navigationWarps;
    if (!warps?.length) return;
    const portal = findClickWarp(grid, player, target, warps);
    if (!portal) return;
    this.clickPath = computeBattleClickPath(grid, bounds, player, portal.from);
    if (this.clickPath) this.clickAfterWarp = target;
  }

  /** 重播跳轉或場景重建後重置插值。 */
  private resetInterpolation(): void {
    this.melee.clear();
    this.loot.clear();
    this.pendingIceContacts.length = 0;
    this.pendingAssassinContacts.length = 0;
    this.previousBattleState = undefined;
    this.previousStoryFrame = undefined;
    this.renderAlpha = 1;
    this.presentationPaused = false;
  }

  /** 依宿主固定步推進。即使本幀略過繪製，也保留對話與過場在戰鬥事件之間的位置。 */
  private advanceFixedStep(): void {
    this.step();
    if (this.story && this.simulator) this.events.captureStoryStep(this.simulator, this.story);
  }

  /** 依本局速度推進固定步，保留同一房間內的相鄰位置供畫面插值。 */
  private step(): void {
    const simulator = this.simulator;
    const input = this.input;
    if (!simulator || !input || !this.state) return;

    const demo = this.activeReplay();
    if (demo) {
      this.stepReplay(demo);
      return;
    }

    const intent = input.readIntent();
    const regularBattle = this.stageId !== 'endless' && !this.story;
    const fullDropDisplay = regularBattle && !this.hooks.readOverlays().compactDrops;
    if (this.hooks.readOverlays().reward || this.hooks.readOverlays().dropReveal ||
        (fullDropDisplay && (simulator.hasPendingDropReveal() || this.loot.hasPendingReveal))) return;
    if (this.story?.dialogue) {
      if (intent.confirm) this.zone.run(() => this.advanceStory());
      return;
    }
    if (this.story?.playingCutscene) {
      this.previousBattleState = undefined;
      this.previousStoryFrame = this.story.frame;
      this.applyStoryCommand(this.story.tick(this.state.player, this.state.wave.elapsedMs, STEP_MS));
      if (this.story.dialogue || !this.story.playingCutscene) {
        this.refreshStory();
        this.hooks.onState();
      }
      return;
    }
    this.previousStoryFrame = undefined;
    if (intent.pause && !this.hooks.readOverlays().options && !this.hooks.readOverlays().picker && !this.state.summary) {
      this.hooks.requestPause();
    }
    if (this.state.summary) return;

    input.applyPointer(intent.tap, STEP_MS / 1000);

    // 鏡頭縮放與旋轉（原作 zoomBy／targetYaw）。
    if (this.scene) {
      const zoomLog = intent.camera.zoomLog + intent.camera.zoomAxis * (STEP_MS / 1000) * ORBIT_CAMERA.zoomKeySpeed;
      if (zoomLog !== 0) this.scene.zoomBy(zoomLog);
      if (intent.camera.rotateDelta !== 0) this.scene.rotateBy(intent.camera.rotateDelta);
      if (intent.camera.rotateAxis !== 0) this.scene.rotateAxis(intent.camera.rotateAxis, STEP_MS / 1000);
    }

    let steps: number = this.stageId === 'endless' ? this.towerSpeed()
      : regularBattle ? this.state.difficulty.pace ?? 1 : 1;
    const cheatSpeed = this.state.cheat?.speed;
    if (cheatSpeed !== undefined) {
      const total = cheatSpeed + this.cheatStepCarry;
      steps = Math.floor(total + 1e-9);
      this.cheatStepCarry = Math.max(0, total - steps);
    }
    let position = { x: this.state.player.x, y: this.state.player.y };
    runBattleSteps(steps, remaining => {
      const before = this.state!;
      if (before.phase !== BattlePhase.Running) return false;

      // 每個固定步使用該步的玩家座標，以相同規則判定點擊路徑。
      const resolved = resolveBattleMoveInput({
        inputX: intent.move.x,
        inputY: intent.move.y,
        yaw: this.scene?.yaw ?? 0,
        player: position,
        clickPath: this.clickPath,
      });
      this.clickPath = resolved.clickPath;
      if (intent.move.x !== 0 || intent.move.y !== 0) this.clickAfterWarp = undefined;
      // 塔的重播存檔只記方向輸入，點地路徑上限交由一般地圖使用。
      const grid = before.roomCombat ? before.mapBounds.walkGrid : this.walkGrid;
      const waypoint = this.stageId !== 'endless' && grid && resolved.clickPath?.[0];
      const battleInput: BattleInput = {
        moveX: resolved.moveX,
        moveY: resolved.moveY,
        ...(waypoint && { waypointDistance: Math.hypot(waypoint.x - position.x, waypoint.y - position.y) }),
      };
      this.recorder?.move(battleInput.moveX, battleInput.moveY);
      // 留下最後兩步供畫面插值。劇情可能在任一步開啟對話，沿用完整投影。
      if (!this.story && remaining >= 2 && simulator.stepIntermediate) {
        const result = simulator.stepIntermediate(STEP_MS, battleInput);
        position = result;
        if (result.phase === BattlePhase.Running && (!fullDropDisplay || !simulator.hasPendingDropReveal())) return true;
        this.state = simulator.getState();
        this.previousBattleState = undefined;
        return false;
      }
      this.state = simulator.step(STEP_MS, battleInput);
      position = this.state.player;
      // 商品房凍結遠征時鐘，但角色仍可行走。停下後也要更新前一幀，避免反覆插值到舊位置。
      if (before.roomCombat?.shop || this.state.wave.elapsedMs !== before.wave.elapsedMs) {
        this.previousBattleState = before;
      }
      // 擊殺開啟對話或過場後，當幀剩餘的倍速步不能繼續推進戰鬥。
      if (this.story?.dialogue || this.story?.playingCutscene) return false;
      return !fullDropDisplay || !simulator.hasPendingDropReveal();
    });
    // 擊殺步保留倒地演出的第零幀，下一步才開始計時。
    if (this.story?.dialogue || this.story?.playingCutscene) {
      this.refreshStory();
    } else if (this.story && this.state.phase === BattlePhase.Running) {
      const revision = this.story.markerRevision;
      const command = this.story.tick(this.state.player, this.state.wave.elapsedMs, STEP_MS);
      this.applyStoryCommand(command);
      if (revision !== this.story.markerRevision || command?.type === 'warp' || this.story.dialogue) {
        this.refreshStory();
      }
    }
    this.hooks.onState();
    // 過門可能在回報戰況時立即換房。每間房使用獨立的地形，第一幀直接呈現新出生點。
    if (this.previousBattleState?.roomCombat?.layout !== this.state.roomCombat?.layout) {
      this.previousBattleState = undefined;
    }
    if (this.hooks.onBossArrive) this.captureBoss(simulator);
    // 尾聲對話會凍結模擬時鐘，立即保存首領結算，不必等待下一次定時存檔。
    const ending = this.story?.rescueRoute?.phase === 'throne';
    if (!simulator.training && (ending || checkpointDue(this.state.wave.elapsedMs, this.lastCheckpoint))) {
      this.lastCheckpoint = this.state.wave.elapsedMs;
      this.hooks.onCheckpoint();
    }
  }

  /** 一般遠征的首領剛登場時，取一次練習快照。故事、無盡塔、重播與訓練不取。 */
  private captureBoss(simulator: BattleSimulator): void {
    const { config } = this.options;
    if (this.bossCaptured || !this.state || !this.hooks.onBossArrive) return;
    if (simulator.training || this.story || this.playback || config.isStory || config.stageId === 'endless') return;
    const capture = captureBossPractice(simulator, this.state, config);
    if (!capture) return;
    this.bossCaptured = true;
    this.hooks.onBossArrive(capture);
  }

  /** 將核心重播游標與最新戰況同步到畫面。 */
  private stepReplay(demo: LocalTowerReplay): void {
    const playback = this.playback;
    if (!playback || !this.replayPlaying() || !this.state) return;
    const before = this.state;
    const firstTick = playback.tick;
    this.state = playback.advance(this.replaySpeed(), SIMULATION_HZ);
    if (playback.tick === firstTick) return;
    this.previousBattleState = before;
    if (playback.tick >= demo.totalTicks || this.state.summary) this.replayPlaying.set(false);
    this.hooks.onState();
  }

  /** 切換播放。已到結尾時先跳回開頭。 */
  toggleReplayPlay(): void {
    const demo = this.activeReplay();
    if (!demo) return;
    if (this.playback && (this.playback.tick >= demo.totalTicks || this.state?.summary)) {
      this.seekReplay(0);
      this.replayPlaying.set(true);
      return;
    }
    this.replayPlaying.set(!this.replayPlaying());
  }

  /** 依展示列選擇改變播放頻率。 */
  setReplaySpeed(speed: TowerDemoSpeed): void {
    this.replaySpeed.set(speed);
  }

  /** 跳轉至指定的錄製 tick。向前重播，向後從原種子重建。 */
  seekReplay(targetTick: number): void {
    const demo = this.activeReplay();
    const playback = this.playback;
    if (!demo || !playback || !this.simulator || this.driver.signal.aborted) return;
    const wasPlaying = this.replayPlaying();
    this.replayPlaying.set(false);
    const before = playback.tick;
    this.state = playback.seek(targetTick);
    if (before !== playback.tick) {
      this.events.discardReplay(this.simulator);
      this.battleSfx.resetSfx();
    }
    this.replayTick.set(playback.tick);
    this.resetInterpolation();
    this.replayPlaying.set(wasPlaying && playback.tick < demo.totalTicks && !this.state.summary);
    this.hooks.onState(true);
  }

  /** 推進正在顯示的劇情對話，並更新場景標記。 */
  advanceStory(): void {
    if (!this.story || !this.state || !this.story.dialogue) return;
    this.applyStoryCommand(this.story.advance(this.state.player));
    if (this.story.rescueRoute?.phase === 'duel') this.hooks.onCheckpoint();
    // 點擊對話可在兩個固定步之間產生過場事件，須先於下一步交付。
    if (this.simulator) this.events.captureStoryStep(this.simulator, this.story);
    this.refreshStory();
    this.hooks.onState();
  }

  /** 讓劇情指令在目前的模擬步生效。 */
  private applyStoryCommand(command: StoryCommand | undefined): void {
    const simulator = this.simulator;
    if (!command || !simulator) return;
    if (command.type === 'warp') {
      this.previousBattleState = undefined;
      this.state = simulator.moveStoryPlayer(command.point.x, command.point.y);
      const target = this.clickAfterWarp;
      this.clickAfterWarp = undefined;
      if (target) this.moveTo(target.x, target.y);
      else if (this.story?.navigationWarps.length) this.clickPath = null;
    }
    if (command.type === 'awaken') this.state = simulator.awakenStoryPlayer();
    if (command.type === 'boss') this.state = simulator.spawnStoryBoss(command.id, command.point.x, command.point.y);
    if (command.type === 'high-orc-cue') {
      this.state = simulator.playStoryHighOrcCue(command.phase, command.point.x, command.point.y);
    }
    if (command.type === 'complete' && !this.hooks.waitForStoryReward()) {
      this.state = simulator.completeStory();
    }
  }

  /** 同步戰場的劇情標記，再請頁面重建對話與目標。 */
  private refreshStory(): void {
    if (!this.story || !this.state) return;
    this.scene?.showStoryTargets([
      ...this.story.targets(),
      ...(this.story.frame?.portals ? [] : this.story.warpTargets().map((point) => ({ ...point, warp: true }))),
    ]);
    this.hooks.onStory();
  }

  /** 依目前戰況切換戰鬥 BGM（關卡原音樂 ↔ MVP/Arena 頭目戰 boss.mp3，尊重設定音量與靜音）。 */
  syncBattleBgm(state: BattleState): void {
    const hasAliveMvp = state.monsters.some((m) => m.tier === MonsterTier.Mvp && m.hp > 0);
    const hasAnyAliveBoss = state.monsters.some((m) => (m.tier === MonsterTier.Mini || m.tier === MonsterTier.Mvp) && m.hp > 0);
    const track = resolveBattleBgmTrack({
      stageId: this.stageId || state.wave.stageId,
      hasAliveMvp,
      hasAnyAliveBoss,
      inLootGrace: state.wave.lootUntilMs !== null,
    });
    if (track !== this.currentBgm) {
      this.currentBgm = track;
      this.audio.useTrack(track);
    }
  }

  /**
   * 把 `char_exp` 除錯事件累積到 `window.__charExpLog`。
   *
   * 只在 `?debug=events` 時呼叫，正常遊玩不會建立這個全域陣列。
   */
  private recordExpDebug(events: readonly BattleEvent[]): void {
    const logs = events.filter((event) => event.type === 'char_exp');
    if (logs.length === 0) return;
    const target = this.elements.canvas.ownerDocument.defaultView as
      (Window & { __charExpLog?: unknown[] }) | null;
    if (!target) return;
    (target.__charExpLog ??= []).push(...logs);
  }

  /** 以同一份戰況交付聊天、音效、提示及畫面。插值只提供給 Renderer。 */
  private render(tick: TickState): void {
    const scene = this.scene;
    const simulator = this.simulator;
    const state = this.state;
    if (!simulator || !state || this.driver.signal.aborted) return;
    const story = this.story;
    if (this.playback) this.replayTick.set(this.playback.tick);
    let playerImpact = false;
    let battleEvents: readonly BattleEvent[] = [];
    const rawEvents = this.events.deliver({
      simulator, story, replay: !!this.activeReplay(),
      debug: this.options.debugEvents ? batch => this.recordExpDebug(batch) : undefined,
      onBattle: batch => { battleEvents = batch; },
      onEffects: (_batch, battle) => { playerImpact = !state.player.dead && hasPlayerImpact(battle); },
      onPresentation: () => {},
    });
    if (this.driver.signal.aborted) return;
    const now = performance.now();
    this.loot.observeDeaths(rawEvents);
    const rewards = this.loot.deferRewards(rawEvents);
    const speed = this.presentationSpeed(state);
    const attackRate = rawEvents.some(event => meleeContacts.has(event))
      ? simulator.attackSpeedBreakdown()?.attacksPerSecond : undefined;
    const interval = attackRate ? 1000 / attackRate : state.player.skills.find(skill => skill.isBasic)?.maxCooldownMs || 350;
    const frame = this.melee.frame(rewards.immediate, now, interval, speed);
    const sound = {
      player: this.battleSfx, manifest: this.manifest,
      pitch: this.cumulativeHitPitch, pitchEnabled: this.preferences().cumulativeHitPitch,
    };
    for (const contact of frame.audio) {
      playBattleAudio(contact.events, {
        ...sound, ...contact, playerImpact: false, critical: contact.events.some(criticalMonsterHitTier),
        roomTrial: this.options.config.roomTrial,
      });
    }
    const assassinSounds = frame.events.filter(event =>
      event.type === 'sfx' && isAssassinImpactSound(event.sound));
    const assassinAt = assassinSounds.length ? this.battleSfx.nextImpactAtMs(performance.now()) : now;
    if (assassinSounds.length) {
      playBattleAudio(assassinSounds, { ...sound, playerImpact: false, critical: false,
        audibleAtMs: assassinAt, impactAtMs: assassinAt, allowLateTalentImpact: this.options.config.officialTalents, signal: this.driver.signal });
    }
    const ice = this.readyIceContact(frame.events, now);
    const assassin = this.readyAssassinContact(ice, now, assassinAt, tick.renderDeltaMs);
    const contact = this.loot.readyFatalContacts(assassin, now, speed);
    const loot = this.loot.frame(state, contact, rewards.dependencies, tick.renderDeltaMs, !!scene);
    const presented = loot.released.length ? [...contact, ...loot.released] : contact;
    if (!this.activeReplay()) {
      let chatEvents = rewards.immediate;
      if (story) {
        const immediate = new Set(rewards.immediate);
        chatEvents = battleEvents.filter(event => immediate.has(event));
      }
      this.hooks.onBattleEvents(loot.released.length ? [...chatEvents, ...loot.released] : chatEvents);
    }
    const needle = frame.events.some(event => event.type === 'fx' && event.fx === 'fx_trial_thunder_ice_needle');
    const immediateAudio = [...frame.events, ...loot.released].filter(event => event.type !== 'sfx' ||
      (!isPaintedTalentSound(event) && !isAssassinImpactSound(event.sound) &&
        !(needle && event.sound === 'ef_lightbolt' && event.volume === .66)));
    if (immediateAudio.length) {
      playBattleAudio(immediateAudio, {
        ...sound, playerImpact, roomTrial: this.options.config.roomTrial,
        critical: frame.events.some(event => !legacyMeleeFeedback.has(event) && criticalMonsterHitTier(event)),
      });
    }
    if (presented.length) this.hooks.onPresentationEvents(state, presented);
    if (this.driver.signal.aborted) return;
    if (scene) this.paintScene(scene, state, presented, tick, now, speed, frame.pose, loot);
    const wizardTrial = this.options.config.wizardTalentsTrial;
    if (scene && (this.options.config.officialTalents || wizardTrial === 'thunderIceNeedle' || wizardTrial === 'doublePageChant')) {
      for (const cue of scene.drainWizardCues()) {
        void this.battleSfx.playSfx(cue, {
          audibleAtMs: performance.now(), allowLateStart: this.options.config.officialTalents, signal: this.driver.signal, limit: 1, volume: .84,
        }).catch(() => undefined);
      }
    }
    for (const impact of presented) {
      if (impact.type !== 'sfx' || !isPaintedTalentSound(impact)) continue;
      const contactAt = performance.now();
      // 受擊反打沒有預備時間，在盾破的影格立即起音。冰牢沿用原有的接觸排程。
      const iceTiming = impact.sound === 'talentIcePrisonImpact'
        ? { audibleAtMs: contactAt, impactAtMs: contactAt } : undefined;
      playBattleAudio([impact], { ...sound, ...iceTiming, allowLateTalentImpact: this.options.config.officialTalents,
        playerImpact: false, critical: false,
        signal: this.driver.signal });
    }
    if (loot.released.length) this.hooks.onPaint(loot.hud, true);
    else this.hooks.onPaint(loot.hud);
  }

  /** 延後接觸回饋以配合輸出緩衝。傷害與擊殺已由本幀的模擬結算。 */
  private readyAssassinContact(events: readonly BattleEvent[], now: number, atMs: number, frameMs: number): readonly BattleEvent[] {
    if (!this.options.config.assassinTrial && !this.options.config.officialTalents) return events;
    const pending = this.pendingAssassinContacts;
    const released: BattleEvent[] = [];
    // 取最靠近起音的影格。卡頓時預覽最多 16 ms，以免刀光提早過多。
    const frameEdge = now + Math.min(16, frameMs / 2);
    while (pending[0] && pending[0].atMs <= frameEdge) released.push(...pending.shift()!.events);
    if (atMs <= now) return released.length ? [...released, ...events] : events;

    const hits = events.filter((event): event is Extract<BattleEvent, { type: 'damage' }> => event.type === 'damage' &&
      (event.part === 'crossSonic' || event.part === 'venomFangs' || event.part === 'venomFangsPoison' ||
        event.part?.startsWith('redShadow.') === true));
    const impact: BattleEvent[] = [];
    for (const event of events) {
      const fx = event.type === 'fx' && (event.fx === 'fx_cross_sonic' || event.fx === 'fx_red_shadow' ||
        event.fx === 'fx_venom_fangs' || event.fx === 'fx_venom_fangs_burst');
      const collapse = event.type === 'monster_die' && hits.some(hit => hit.x === event.x && hit.y === event.y);
      if (fx || collapse || (event.type === 'damage' && hits.includes(event))) impact.push(event);
      else released.push(event);
    }
    // 兩次接觸相距很短時仍按模擬順序顯示，避免音訊時鐘微幅抖動造成倒序。
    pending.push({ atMs, events: impact });
    return released;
  }

  /** 將已完成的冰牢畫面與配音排進同一個呈現影格。模擬時刻照常推進。 */
  private readyIceContact(events: readonly BattleEvent[], now: number): readonly BattleEvent[] {
    if (this.options.config.wizardTalentsTrial !== 'icePrison' && !this.options.config.officialTalents) return events;
    const pending = this.pendingIceContacts;
    const released: BattleEvent[] = [];
    while (pending[0] && pending[0].atMs <= now) released.push(...pending.shift()!.events);
    if (!events.some(event => event.type === 'fx' && event.fx === 'fx_trial_ice_prison')) {
      return released.length ? [...released, ...events] : events;
    }
    const impacts: BattleEvent[] = [];
    const struck = events.filter((event): event is Extract<BattleEvent, { type: 'damage' }> =>
      event.type === 'damage' && event.part === 'icePrison');
    for (const event of events) {
      const ice = event.type === 'fx' && (event.fx === 'fx_trial_ice_prison' || event.fx === 'fx_trial_ice_prison_enemy');
      const sound = event.type === 'sfx' && event.sound === 'talentIcePrisonImpact';
      const collapse = event.type === 'monster_die' && struck.some(hit => hit.x === event.x && hit.y === event.y);
      if (ice || sound || (event.type === 'damage' && event.part === 'icePrison') || collapse) impacts.push(event);
      else released.push(event);
    }
    pending.push({ atMs: now + ICE_PRISON_PRESENTATION_MS, events: impacts });
    return released;
  }

  /** 讓接觸時間軸與場景沿用相同的重播及戰鬥倍速。 */
  private presentationSpeed(state: BattleState): number {
    return this.activeReplay() ? this.replaySpeed() : state.cheat?.speed ?? (this.stageId === 'endless' ? this.towerSpeed()
      : this.story ? 1 : state.difficulty.pace ?? 1);
  }

  /** 套用不影響 HUD 或模擬器的近戰畫面，再用同一幀時序繪製場景。 */
  private paintScene(
    scene: BattleScene, state: BattleState, events: readonly BattleEvent[], tick: TickState,
    now: number, speed: number, melee: MeleeContactPose | undefined, loot: ReturnType<BattleLootPresentation['frame']>,
  ): void {
    const story = this.story;
    const demo = this.activeReplay();
    const replayFinished = demo && this.replayTick() >= demo.totalTicks;
    const paused = state.phase !== BattlePhase.Running || this.hooks.readOverlays().reward || this.hooks.readOverlays().dropReveal
      || Boolean(story?.dialogue) || (demo !== null && !this.replayPlaying());
    const replayRate = this.playback?.ticksPerStep(this.replaySpeed(), SIMULATION_HZ) ?? 1;
    if (state.summary || state.player.dead || replayFinished) this.renderAlpha = 1;
    else if (!paused) {
      this.renderAlpha = replayRate < 1 ? Math.min(1, (this.playback?.remainder ?? 0) + tick.alpha * replayRate) : tick.alpha;
    }
    const visualDelta = paused || this.presentationPaused ? 0 : tick.renderDeltaMs;
    this.presentationPaused = paused;
    const visualState = this.interpolation.sample(this.previousBattleState, state, this.renderAlpha);
    const storyFrame = interpolateStoryFrame(this.previousStoryFrame, story?.frame, this.renderAlpha);
    let visibleState = visualState;
    if (loot.pickups !== state.pickups) {
      const interpolation = new Map(visualState.pickups.map(pickup => [pickup.id, pickup]));
      const originals = new Set(state.pickups);
      const pickups = loot.pickups.map(pickup =>
        originals.has(pickup) ? interpolation.get(pickup.id) ?? pickup : pickup);
      visibleState = { ...visualState, pickups };
    }
    const meleeState = this.melee.scene(visibleState, now);
    scene.render(this.loot.scene(meleeState), events, storyFrame, {
      deltaMs: visualDelta, speed, visibleFrameMs: tick.renderDeltaMs, alpha: this.renderAlpha,
      ...(loot.landed.size && { lootOrigins: loot.landed }),
      ...(this.loot.hasPendingReward && { presentingLoot: true }),
      ...(this.loot.hasPendingDeathPose && { onDeathPoses: isDrawn => this.loot.confirmDeathPoses(isDrawn) }),
      ...(melee && { melee, contactTargets: meleeDamageTargets }),
    });
  }

  /** 記錄塔樓的手動選卡，供結算後的本機重播使用。 */
  recordChoice(index: number): void {
    this.recorder?.choose(index);
  }

  /** 結算頁只負責保存錄製器交付的本機塔樓重播。 */
  finishedReplay(): LocalTowerReplay | undefined {
    if (!this.baseInitConfig || !this.state) return;
    return this.recorder?.finish(this.baseInitConfig, this.state, () => this.simulator?.toSnapshot().affixLoadout);
  }
}
