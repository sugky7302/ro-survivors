import type { NgZone } from '@angular/core';
import { signal } from '@angular/core';

import { type Character, hasHunterFalcon } from '@entities/character';
import { MONSTER_SUBSTITUTE_SOUND_IDS, MonsterTier } from '@entities/monster';
import { petSpriteId } from '@entities/pet';
import { type PlayerPreferences, resolveFpsLimit } from '@entities/player-settings';
import type { RunSnapshotV1 } from '@entities/run-session';
import {
  appendReplayInput, sampleReplayInputAtTick, type LocalTowerReplay, type TowerDemoSpeed,
  type TowerReplayInputRun, type TowerReplayPick, type TowerSpeed,
} from '@entities/tower';
import { buildPaperdollLook } from '@features/manage-cosmetics';
import type { MenuAudio } from '@features/settings';
import {
  fetchAssetManifest, resolveManifestMapUrl, resolveManifestIconUrl, resolveManifestSoundUrl,
  type AssetManifest, type PaperdollEquipmentLook,
} from '@shared/lib/assets';
import type { BgmId, GameAudio } from '@shared/lib/audio';
import { MOUSE_FOLLOW_INTERVAL, stepMouseFollow } from '@shared/lib/click-move';
import { GameLoop, type TickState } from '@shared/lib/game-loop';
import { InputRouter } from '@shared/lib/input';
import { ORBIT_CAMERA } from '@shared/lib/orbit-camera';
import type { TranslateService, Translator } from '@shared/lib/i18n';
import type { WalkGrid } from '@shared/lib/walk-grid';
import { CELL_SIZE } from '@shared/lib/world-renderer';

import { CumulativeHitPitch } from '../lib/hit-feedback/cumulative-hit-pitch';
import { criticalMonsterHitTier } from '../lib/hit-feedback/battle-hit-feedback';
import { hasPlayerImpact } from '../lib/hit-feedback/player-hit-feedback';
import { BattleInterpolation, interpolateStoryFrame } from '../lib/scene/battle-interpolation';
import { BattleScene } from '../lib/scene/battle-scene';
import type { BattleSceneDamageNumberOptions } from '../lib/scene/battle-scene-damage-numbers';
import { buildArenaTowerReplay } from '../model/arena-tower-recording';
import { arenaVersionRules, expeditionConfigs } from '../model/arena-expedition-config';
import { canBattleClickMove, computeBattleClickPath, findClickWarp, resolveBattleMoveInput, type BattleClickBounds, type Point2 } from '../model/battle-click-move';
import {
  CRITICAL_HIT_SFX, criticalHitSoundUrls, GEM_PICKUP_SFX, MONSTER_FUSE_SOUNDS,
  resolveBattleBgmTrack, ZENY_PICKUP_SFX,
} from '../model/battle-audio';
import { BattlePhase, type BattleEvent, type BattleInitConfig, type BattleInput, type BattleSimulator, type BattleState } from '../model/battle-state';
import { createBattleReplayRng } from '../model/deterministic-rng';
import { runBattleSteps } from '../model/simulation/battle-fixed-step';
import { createBattleSimulator } from '../model/simulation/battle-simulator';
import { RANGED_ATTACK_SOUNDS, resolveStageScript } from '../model/spawning/wave-spawner';
import type { StoryFrame } from '../model/story/story-frame';
import type { StoryController, StoryCommand, StoryMap } from '../model/story/story-runtime';
import { resolveStageStory, stageRegistry } from '../stages/registry';

const SIMULATION_HZ = 60;
const STEP_MS = 1000 / SIMULATION_HZ;

/** 正式頁提供已驗證的入場資料。只有續玩或重播需要恢復規則。 */
export interface BattleArenaMountOptions {
  readonly config: BattleInitConfig;
  readonly snapshot?: RunSnapshotV1;
  readonly replay?: LocalTowerReplay;
  readonly debugEvents: boolean;
  readonly damageNumbers: BattleSceneDamageNumberOptions;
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
  /** 推進後發佈狀態，頁面可進行結算。 */
  onState(): void;
  /** 劇情進度有變動時重建目標及對話。 */
  onStory(): void;
  /** 如需顯示獎勵介面便回傳 true，由頁面稍後完成劇情。 */
  waitForStoryReward(): boolean;
  /** 按模擬順序交付這個影格的戰鬥聊天事件。 */
  onBattleEvents(events: readonly BattleEvent[]): void;
  /** 交付本影格事件，供頁面顯示公告與戰利品。 */
  onPresentationEvents(state: BattleState, events: readonly BattleEvent[]): void;
  /** 畫布已繪製，頁面可以更新 HUD。 */
  onPaint(state: BattleState): void;
  /** 每十秒或頁面暫停時，要求頁面保存有效局。 */
  onCheckpoint(): void;
  /** 遮蔽頁籤時讓頁面保存場次並套用暫停偏好。 */
  onHide(): void;
  /** 角色素材可用後，讓頁面建立 HUD 頭像。 */
  onAppearance(manifest: AssetManifest, character: Character, parts: PaperdollEquipmentLook): void;
  /** 更新場景前，等待正式頁所用的語系領域。 */
  prepareTranslations(): Promise<unknown>;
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
  private readonly lifetime = new AbortController();
  private readonly interpolation = new BattleInterpolation();
  private readonly cumulativeHitPitch = new CumulativeHitPitch();
  private readonly mouseCleanups: Array<() => void> = [];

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
  private loop: GameLoop | null = null;
  private walkGrid: WalkGrid | null = null;
  private clickBounds: BattleClickBounds | null = null;
  private clickPath: Point2[] | null = null;
  private clickAfterWarp?: Point2;
  private mouseX = 0;
  private mouseY = 0;
  private mouseHold = false;
  private mouseFollowAccum = 0;
  private cheatStepCarry = 0;
  private lastCheckpoint = 0;
  private currentBgm: BgmId | null = null;
  private replayAcc = 0;
  private replayPickCursor = 0;
  private readonly recordSeed: number;
  private readonly recordStartedAt: number;
  private recordTick = 0;
  private readonly recordRuns: TowerReplayInputRun[] = [];
  private readonly recordPicks: TowerReplayPick[] = [];
  private replaySaved = false;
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
    this.recordSeed = options.replay?.seed ?? ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0);
    this.recordStartedAt = options.replay ? 0 : Date.now();
  }

  /** 回報執行中的關卡 ID。 */
  private get stageId(): string {
    return this.options.config.stageId;
  }

  /** 把當前顯示與音效偏好交給已建立的資源。 */
  applyPreferences(): void {
    const prefs = this.preferences();
    this.battleSfx.setConfig(prefs);
    this.loop?.setFpsLimit(resolveFpsLimit(prefs));
    this.scene?.applyDisplaySettings(prefs);
  }

  /** 暫停或恢復 Options 與戰利品視窗的輸入監聽。 */
  setInputEnabled(enabled: boolean): void {
    if (enabled) this.input?.attach();
    else this.input?.detach();
  }

  /** 交還鍵盤給聊天視窗並結束目前的點地移動。 */
  clearMovement(): void {
    this.input?.clearKeyboard();
    this.clickPath = [];
    this.clickAfterWarp = undefined;
    this.mouseHold = false;
  }

  /** 取消舊載入並釋放本局監聽、固定步與 WebGL 資源。 */
  dispose(options?: { readonly releaseContext?: boolean }): void {
    if (this.lifetime.signal.aborted) return;
    this.lifetime.abort();
    for (const cleanup of this.mouseCleanups.splice(0)) cleanup();
    this.loop?.stop();
    this.loop = null;
    this.input?.detach();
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
    const resume = snapshot !== undefined;
    const { signal } = this.lifetime;
    if (signal.aborted) return;
    const document = this.elements.canvas.ownerDocument;
    document.defaultView?.addEventListener('pagehide', () => this.hooks.onCheckpoint(), { signal });
    document.addEventListener('visibilitychange', () => this.hooks.onHide(), { signal });
    const manifest = await fetchAssetManifest();
    if (this.lifetime.signal.aborted) return;
    this.manifest = manifest;
    for (const url of criticalHitSoundUrls(manifest)) this.battleSfx.preloadSfx(url);
    const monsterSounds = new Set([
      ...Object.values(RANGED_ATTACK_SOUNDS), ...Object.values(MONSTER_FUSE_SOUNDS), ...MONSTER_SUBSTITUTE_SOUND_IDS,
    ]);
    for (const sound of monsterSounds) {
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
      const response = await fetch(mapUrl, { signal: this.lifetime.signal });
      if (response.ok) {
        map = (await response.json()) as StoryMap;
        if (this.lifetime.signal.aborted) return;
      } else if (stageStory) {
        throw new Error('Missing story map');
      }
    } else if (stageStory) {
      throw new Error('Missing story terrain');
    }
    if (!map && script.spawnCell) throw new Error('無法載入遠征地形');
    const canvas = this.elements.canvas;
    const size = map ? { width: map.width * CELL_SIZE, height: map.height * CELL_SIZE } : undefined;
    const scene = new BattleScene(
      canvas, manifest, mapId, this.options.damageNumbers, size, undefined,
      this.elements.monsterHpCanvas, this.elements.multiCastNotice,
    );
    scene.playNativeMonsterSound = (sound) => {
      const url = resolveManifestSoundUrl(manifest, sound);
      if (url) void this.battleSfx.playSfx(url, { volume: 0.3, limit: 3 }).catch(() => undefined);
    };
    scene.mountStageView(stageModule?.view);
    bindBattleSceneTranslator(scene, this.translate);
    this.scene = scene;
    scene.applyDisplaySettings(this.preferences());
    scene.resize(canvas.clientWidth || 1280, canvas.clientHeight || 800);
    if (map) await scene.ready;
    if (this.lifetime.signal.aborted) return;
    // 可行走格直接取 terrain 已載入的 collision（含 origin 偏移），不重複下載。
    this.walkGrid = scene.walkGrid();
    if (size) this.clickBounds = { x0: 0, y0: 0, x1: size.width, y1: size.height };
    if (map) this.story = stageStory?.create(map, (x, y) => scene.isWalkable(x, y));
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
    const { base, initial } = expeditionConfigs(config, {
      seed: this.recordSeed, rules, debugEvents: this.options.debugEvents, story, fieldBounds, replay,
      walkGrid: this.walkGrid, isWalkable: (x, y) => scene.isWalkable(x, y),
    });
    this.baseInitConfig = base;
    this.simulator = createBattleSimulator();
    this.state = resume && snapshot ? this.simulator.fromSnapshot(snapshot, initial) : this.simulator.init(initial);
    if (resume && snapshot && story) stageModule?.snapshot?.restoreStory(story, snapshot, this.state);
    this.lastCheckpoint = this.state.wave.elapsedMs;
    this.hooks.onState();
    this.refreshStory();
    const parts = buildPaperdollLook(manifest, config.character, config.stash.inventory, config.wornCosmetics ?? {});
    const pet = config.character.pet && config.pets ? petSpriteId(config.pets, config.character.pet) : undefined;
    const state = this.state;
    const theme = state.endless?.themeId;
    await Promise.all([
      scene.setPlayerLook(config.character.look, parts, pet, hasHunterFalcon(config.character)),
      scene.prepareMonsters(state),
      this.hooks.prepareTranslations(),
      theme ? scene.setTerrainTheme(theme).catch(() => undefined) : undefined,
    ]);
    if (this.lifetime.signal.aborted || this.scene !== scene) return;
    scene.render(state, [], this.story?.frame, { deltaMs: 0, speed: 1 });
    this.visible.set(true);
    this.hooks.onAppearance(manifest, config.character, parts);

    this.bindMouseClick(canvas);
    this.input = new InputRouter(canvas, { gamepadEnabled: true });
    this.input.attach();
    this.zone.runOutsideAngular(() => {
      this.loop = new GameLoop({
        fixedStepMs: STEP_MS,
        onUpdate: () => this.step(),
        onRender: (tick) => this.render(tick),
      });
      this.loop.setFpsLimit(resolveFpsLimit(this.preferences()));
      this.loop.start();
    });
  }

  /** 原作戰鬥 `qT`：滑鼠左鍵點擊移動，按住時每 0.12s 重新取點，放開停止。 */
  private bindMouseClick(canvas: HTMLCanvasElement): void {
    const rect = () => canvas.getBoundingClientRect();
    const onPointerDown = (event: PointerEvent): void => {
      if (event.pointerType !== 'mouse' || event.button !== 0) return;
      const r = rect();
      this.mouseX = event.clientX - r.left;
      this.mouseY = event.clientY - r.top;
      this.mouseHold = true;
      this.mouseFollowAccum = 0;
      this.pickToMove();
    };
    const onPointerMove = (event: PointerEvent): void => {
      if (event.pointerType !== 'mouse') return;
      const r = rect();
      this.mouseX = event.clientX - r.left;
      this.mouseY = event.clientY - r.top;
    };
    const onPointerUp = (event: PointerEvent): void => {
      if (event.button === 0) this.mouseHold = false;
    };
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    this.mouseCleanups.push(() => {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    });
  }

  /** 依目前滑鼠位置拾取地面點並 moveTo。 */
  private pickToMove(): void {
    const ground = this.scene?.pickGround(this.mouseX, this.mouseY);
    if (ground) this.moveTo(ground.x, ground.y);
  }

  /** 原作戰鬥 `moveTo`：state 不是 playing 或死亡時忽略；夾邊界 → nearestWalkable → pathTo。 */
  private moveTo(x: number, y: number): void {
    if (!this.state) return;
    if (!canBattleClickMove(
      this.state.phase,
      this.state.player.dead,
      this.hooks.readOverlays().reward,
      this.hooks.readOverlays().dropReveal,
      this.story?.dialogue !== undefined,
    )) return;
    const bounds = this.clickBounds;
    if (!bounds) return;
    const target = { x, y };
    const player = this.state.player;
    this.clickAfterWarp = undefined;
    this.clickPath = computeBattleClickPath(this.walkGrid, bounds, player, target);
    if (this.clickPath || !this.walkGrid) return;
    const warps = this.story?.navigationWarps;
    if (!warps?.length) return;
    const portal = findClickWarp(this.walkGrid, player, target, warps);
    if (!portal) return;
    this.clickPath = computeBattleClickPath(this.walkGrid, bounds, player, portal.from);
    if (this.clickPath) this.clickAfterWarp = target;
  }

  /** 重播跳轉或場景重建後重置插值。 */
  private resetInterpolation(): void {
    this.previousBattleState = undefined;
    this.previousStoryFrame = undefined;
    this.renderAlpha = 1;
    this.presentationPaused = false;
  }

  /** 讀取一次實體輸入，並依本局速度推進相應數量的固定步。 */
  private step(): void {
    const simulator = this.simulator;
    const input = this.input;
    if (!simulator || !input || !this.state) return;

    const demo = this.activeReplay();
    if (demo) {
      this.stepReplay(demo, simulator);
      return;
    }

    const intent = input.readIntent();
    const regularBattle = this.stageId !== 'endless' && !this.story;
    const fullDropDisplay = regularBattle && !this.hooks.readOverlays().compactDrops;
    if (this.hooks.readOverlays().reward || this.hooks.readOverlays().dropReveal || (fullDropDisplay && simulator.hasPendingDropReveal())) return;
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

    // 觸控輕點 → 點擊移動（原作 KE.tap → moveTo）。
    if (intent.tap) {
      const rect = this.elements.canvas.getBoundingClientRect();
      const ground = this.scene?.pickGround(intent.tap.x - rect.left, intent.tap.y - rect.top);
      if (ground) this.moveTo(ground.x, ground.y);
    }
    // 按住滑鼠左鍵每 0.12s 重新取點（原作 qT.update 的 followIn/mN）。
    if (this.mouseHold) {
      const follow = stepMouseFollow(this.mouseFollowAccum, STEP_MS / 1000, MOUSE_FOLLOW_INTERVAL);
      this.mouseFollowAccum = follow.accum;
      if (follow.refire) this.pickToMove();
    }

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
    runBattleSteps(steps, () => {
      const before = this.state!;
      if (before.phase !== BattlePhase.Running) return false;

      // 每個固定步使用該步的玩家座標，以相同規則判定點擊路徑。
      const resolved = resolveBattleMoveInput({
        inputX: intent.move.x,
        inputY: intent.move.y,
        yaw: this.scene?.yaw ?? 0,
        player: before.player,
        clickPath: this.clickPath,
      });
      this.clickPath = resolved.clickPath;
      if (intent.move.x !== 0 || intent.move.y !== 0) this.clickAfterWarp = undefined;
      // 塔的重播存檔只記方向輸入，點地路徑上限交由一般地圖使用。
      const waypoint = this.stageId !== 'endless' && this.walkGrid && resolved.clickPath?.[0];
      const battleInput: BattleInput = {
        moveX: resolved.moveX,
        moveY: resolved.moveY,
        ...(waypoint && { waypointDistance: Math.hypot(waypoint.x - before.player.x, waypoint.y - before.player.y) }),
      };
      if (this.stageId === 'endless') {
        appendReplayInput(this.recordRuns, battleInput.moveX, battleInput.moveY);
        this.recordTick += 1;
      }
      this.state = simulator.step(STEP_MS, battleInput);
      if (this.state.wave.elapsedMs !== before.wave.elapsedMs) this.previousBattleState = before;
      return !fullDropDisplay || !simulator.hasPendingDropReveal();
    });
    if (this.story && this.state.phase === BattlePhase.Running) {
      this.applyStoryCommand(this.story.tick(this.state.player, this.state.wave.elapsedMs, STEP_MS));
    }
    this.hooks.onState();
    if (this.state.wave.elapsedMs - this.lastCheckpoint >= 10_000) {
      this.lastCheckpoint = this.state.wave.elapsedMs;
      this.hooks.onCheckpoint();
    }
  }

  /** 讓錄製速度與目前固定步頻率共用同一個時間基準。 */
  private stepReplay(demo: LocalTowerReplay, simulator: BattleSimulator): void {
    if (!this.replayPlaying() || !this.state) return;
    const before = this.state;
    const firstTick = this.replayTick();
    this.replayAcc = Math.min(this.replayAcc + this.replayTicksPerStep(demo), 48);
    while (this.replayAcc >= 1 && this.replayTick() < demo.totalTicks && !this.state.summary) {
      this.replayAcc -= 1;
      this.advanceOneReplayTick(demo, simulator);
    }
    if (this.replayTick() !== firstTick) this.previousBattleState = before;
    if (this.replayTick() >= demo.totalTicks || this.state.summary) {
      this.replayPlaying.set(false);
    }
    this.hooks.onState();
  }

  /** 換算本影格應播放的錄製步數。 */
  private replayTicksPerStep(demo: LocalTowerReplay): number {
    return this.replaySpeed() * (demo.tickRate ?? 30) / SIMULATION_HZ;
  }

  /** 先套用已錄製的選卡，再推進同一 tick 的方向輸入。 */
  private advanceOneReplayTick(demo: LocalTowerReplay, simulator: BattleSimulator): void {
    const tick = this.replayTick();
    while (this.state?.phase === BattlePhase.Picker && this.replayPickCursor < demo.picks.length) {
      const nextPick = demo.picks[this.replayPickCursor]!;
      if (nextPick.tick > tick) break;
      this.replayPickCursor += 1;
      this.state = simulator.choosePickerOption(nextPick.choiceIndex);
    }
    if (this.state?.phase === BattlePhase.Picker) {
      this.state = simulator.choosePickerOption(0);
    }
    const sample = sampleReplayInputAtTick(demo.runs, tick);
    // 舊重播的輸入、選卡與隨機序列都依原本的步長執行。
    this.state = simulator.step(1000 / (demo.tickRate ?? 30), { moveX: sample.moveX, moveY: sample.moveY });
    this.replayTick.set(tick + 1);
  }

  /** 切換播放。已到結尾時先跳回開頭。 */
  toggleReplayPlay(): void {
    const demo = this.activeReplay();
    if (!demo) return;
    if (this.replayTick() >= demo.totalTicks) {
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
    const simulator = this.simulator;
    const base = this.baseInitConfig;
    if (!demo || !simulator || !base) return;
    const clamped = Math.max(0, Math.min(demo.totalTicks, Math.trunc(targetTick)));
    const wasPlaying = this.replayPlaying();
    this.replayPlaying.set(false);
    if (clamped < this.replayTick()) {
      this.state = simulator.init({ ...base, seed: demo.seed, rng: createBattleReplayRng(demo.seed) });
      this.replayTick.set(0);
      this.replayPickCursor = 0;
    }
    while (this.replayTick() < clamped && this.state && !this.state.summary) {
      this.advanceOneReplayTick(demo, simulator);
    }
    this.replayAcc = 0;
    this.resetInterpolation();
    this.replayPlaying.set(wasPlaying && this.replayTick() < demo.totalTicks);
    this.hooks.onState();
  }

  /** 推進正在顯示的劇情對話，並更新場景標記。 */
  advanceStory(): void {
    if (!this.story || !this.state || !this.story.dialogue) return;
    this.applyStoryCommand(this.story.advance(this.state.player));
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

  /** 累積升級：進行中可領取已累積的升級或已付費的寶箱。 */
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

  /** 消費戰鬥事件，並以最新模擬狀態繪製畫面。 */
  private render(tick: TickState): void {
    const scene = this.scene;
    const simulator = this.simulator;
    const state = this.state;
    if (!scene || !simulator || !state) return;
    const story = this.story;
    const battleEvents = simulator.drainEvents();
    if (this.options.debugEvents) this.recordExpDebug(battleEvents);
    if (!this.activeReplay()) this.hooks.onBattleEvents(battleEvents);
    const cinematicEvents = story?.drainCinematicEvents();
    const events = cinematicEvents?.length ? [...battleEvents, ...cinematicEvents] : battleEvents;
    if (!state.player.dead && hasPlayerImpact(battleEvents)) {
      void this.battleSfx.playSfx('battle/player-impact.wav', { volume: 0.45, limit: 1 }).catch(() => undefined);
    }
    if (events.some(criticalMonsterHitTier)) {
      const urls = criticalHitSoundUrls(this.manifest);
      // 音效變體使用呈現層的亂數，避免改變戰鬥與重播結果。
      const url = urls[Math.floor(Math.random() * urls.length)];
      void this.battleSfx.playSfx(url, CRITICAL_HIT_SFX.options).catch(() => undefined);
    }
    const hitRates = this.cumulativeHitPitch.collect(events, this.preferences().cumulativeHitPitch);
    let gemSounds = 0;
    let zenySounds = 0;
    for (const event of events) {
      if (event.type === 'monster_die') {
        story?.defeated(event.defId, event);
      }
      if (event.type === 'tower_theme') void scene.setTerrainTheme(event.themeId).catch(() => undefined);
      if (event.type === 'sfx' && this.manifest) {
        const isGemPickup = event.sound === GEM_PICKUP_SFX.sound && event.minIntervalMs === GEM_PICKUP_SFX.minIntervalMs;
        const isZenyPickup = event.sound === ZENY_PICKUP_SFX.sound && event.minIntervalMs === ZENY_PICKUP_SFX.minIntervalMs;
        if (isGemPickup && gemSounds >= GEM_PICKUP_SFX.limit) continue;
        if (isZenyPickup && zenySounds >= ZENY_PICKUP_SFX.limit) continue;
        const url = resolveManifestSoundUrl(this.manifest, event.sound);
        if (url) {
          if (isGemPickup) gemSounds++;
          if (isZenyPickup) zenySounds++;
          const voiceKey = isGemPickup ? 'gem-pickup' : isZenyPickup ? 'zeny-pickup' : event.voiceKey;
          const playbackRate = hitRates?.get(event);
          void this.battleSfx.playSfx(url, {
            volume: event.volume ?? 1,
            ...(playbackRate !== undefined ? { playbackRate } : {}),
            ...(voiceKey !== undefined ? { voiceKey } : {}),
            ...(event.limit !== undefined ? { limit: event.limit } : {}),
            ...(event.minIntervalMs !== undefined ? { minIntervalMs: event.minIntervalMs } : {}),
          }).catch(() => undefined);
        }
      }
    }
    this.hooks.onPresentationEvents(state, events);
    const demo = this.activeReplay();
    const replayFinished = demo && this.replayTick() >= demo.totalTicks;
    const paused = state.phase !== BattlePhase.Running || this.hooks.readOverlays().reward || this.hooks.readOverlays().dropReveal
      || Boolean(story?.dialogue) || (demo !== null && !this.replayPlaying());
    const replayRate = demo ? this.replayTicksPerStep(demo) : 1;
    if (state.summary || state.player.dead || replayFinished) this.renderAlpha = 1;
    else if (!paused) {
      this.renderAlpha = replayRate < 1 ? Math.min(1, this.replayAcc + tick.alpha * replayRate) : tick.alpha;
    }
    const speed = demo ? this.replaySpeed() : state.cheat?.speed ?? (this.stageId === 'endless' ? this.towerSpeed()
      : story ? 1 : state.difficulty.pace ?? 1);
    const visualDelta = paused || this.presentationPaused ? 0 : tick.renderDeltaMs;
    this.presentationPaused = paused;
    const visualState = this.interpolation.sample(this.previousBattleState, state, this.renderAlpha);
    const storyFrame = interpolateStoryFrame(this.previousStoryFrame, story?.frame, this.renderAlpha);
    scene.render(visualState, events, storyFrame, { deltaMs: visualDelta, speed, visibleFrameMs: tick.renderDeltaMs });
    this.hooks.onPaint(state);
  }

  /** 記錄塔樓的手動選卡，供結算後的本機重播使用。 */
  recordChoice(index: number): void {
    if (this.stageId === 'endless' && !this.activeReplay()) this.recordPicks.push({ tick: this.recordTick, choiceIndex: index });
  }

  /** 產出本局塔樓重播。結算頁負責寫入儲存空間。 */
  finishedReplay(): LocalTowerReplay | undefined {
    const summary = this.state?.summary;
    if (!summary?.endless || summary.cheat || this.replaySaved || this.activeReplay()) return;
    this.replaySaved = true;
    const config = this.baseInitConfig;
    if (!config || !this.state) return undefined;
    return buildArenaTowerReplay(config, this.state, summary.endless, {
      seed: this.recordSeed,
      startedAt: this.recordStartedAt,
      totalTicks: this.recordTick,
      tickRate: SIMULATION_HZ,
      runs: this.recordRuns,
      picks: this.recordPicks,
    }, () => this.simulator?.toSnapshot().affixLoadout);
  }
}
