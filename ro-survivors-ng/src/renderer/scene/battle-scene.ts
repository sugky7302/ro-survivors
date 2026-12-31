import type { MeleeContactPose } from '../sprites/paperdoll-animation';
import { warmHitDraw } from '../effects/hit-feedback/warm-hit-draw';
import { spriteFrame } from '../sprites/sprite-frame';
import * as THREE from 'three';
import type {
  BattleTranslator as Translator, BattleDisplaySettings as PlayerPreferences, BattleRenderServices,
} from './battle-render-services';
import type {
  CharacterLook, StoryFrame, BattleEvent, BattleMonsterState, BattlePlayerState, BattleProjectileState,
  BattleState, BattleZoneState,
} from '@game/presentation';
import type { MonsterHpSample, bindMonsterHpOverlay } from '../sprites/monster-hp-overlay';
import type { bindStagePresentation } from '../stages/registry';
import type { StagePresentation as StageModule, StageView } from '../stages/stage-view';
import { deepTideAreaVisuals } from '../stages/deep_tide_rift/deep-tide-attacks';
import { createBowProjectileGeometry, createBowProjectileTexture } from '../effects/skills/bow-projectile';
import { createRodProjectileTexture } from '../effects/skills/rod-projectile';
import type { EffectMesh, bindBattleBossVisuals } from '../effects/encounters/battle-boss-visuals';
import { IronwallBashVisuals } from '../effects/skills/ironwall-bash-visuals';
import { PierceVisuals } from '../effects/skills/pierce-visuals';
import { paperdollDirection } from '../sprites/paperdoll-animation';
import { BattleCastBars } from '../effects/skills/battle-cast-bars';
import type { BattleSpriteBatches } from '../sprites/battle-sprite-batches';
import { BattleHitSparks } from '../effects/hit-feedback/battle-hit-sparks';
import { BattleHitFeedback, isDirectMonsterHit, type MonsterImpactPose } from '../effects/battle-hit-feedback';
import type {
  BattleSceneDamageNumbers, BattleSceneDamageNumberOptions, ProjectedDamageNumber,
} from './battle-scene-damage-numbers';
import type { AssetManifest } from '../resources/manifest.types';
import type { PaperdollEquipmentLook } from '../resources/paperdoll.types';
import type { SpriteAsset } from '../resources/sprite.types';
import type { WalkGrid } from '@engine';
import type { BattleCamera } from '../camera/battle-camera';
import { ProjectileBatch } from './projectile-batch';
import { BattleViewport } from './battle-viewport';
import { SpriteBillboard, spriteFrameRect } from '../sprites/sprite-billboard';
import { CELL_SIZE, type TerrainRenderer } from '../terrain/terrain';
import { RoomSlowVisuals, roomSlowRemaining } from '../effects/encounters/room-slow-visuals';
import { ConcentrationVisuals } from '../effects/skills/concentration-visuals';
import type { WorldRenderer, WorldRendererOptions } from './world-renderer';
import type { bindBattleSceneEffects } from './battle-scene-effects';
import type { bindBattlePlayerVisuals } from '../sprites/battle-player-visuals';
import type { bindBattleMonsterVisuals } from '../sprites/battle-monster-visuals';
import type { bindBattleCastVisuals } from '../effects/skills/battle-cast-visuals';
import type { bindBattlePickupVisuals } from '../effects/pickups/battle-pickup-visuals';
import type { bindFestivalVisuals } from '../stages/festival/festival-visuals';
import type { bindMageSkillVisuals } from '../effects/skills/mage-skill-visuals';
import type { bindMapTorchVisuals } from '../stages/pyramid/map-torch-visuals';

/** 綁定戰鬥場景的畫面依賴。各場景分別建立及釋放實例。 */
export function bindBattleScene(services: BattleRenderServices,
  layers: ReturnType<typeof bindStagePresentation>
    & ReturnType<typeof bindBattleSceneEffects>
    & ReturnType<typeof bindBattlePlayerVisuals>
    & ReturnType<typeof bindBattleMonsterVisuals>
    & ReturnType<typeof bindBattleCastVisuals>
    & ReturnType<typeof bindBattleBossVisuals>
    & ReturnType<typeof bindBattlePickupVisuals>
    & ReturnType<typeof bindFestivalVisuals>
    & ReturnType<typeof bindMageSkillVisuals>
    & ReturnType<typeof bindMapTorchVisuals>
    & ReturnType<typeof bindMonsterHpOverlay>) {
  const {
    DEFAULT_PREFERENCES, resolveManifestMapUrl, BattlePhase, bossAttackLabelKey, formatTranslation,
  } = services;
  const {
    stageArt,
    BattleSceneEffects,
    BattlePlayerVisuals, loadBattlePaperdollAppearance,
    BattleMonsterVisuals,
    BattleCastVisuals,
    BattleBossVisuals, bossAreaGeometry, placeBossArea, showAboveTerrain,
    BattlePickupVisuals,
    festivalAreaVisuals, festivalProjectileColor, rotateFestivalProjectile,
    MageSkillVisuals,
    MapTorchVisuals,
    MonsterHpOverlay, monsterHpStyle,
  } = layers;

  const BOSS_AREA_FX = {
    wave: { color: 0x91deff, durationMs: 800 },
    wave_cone: { color: 0x91deff, durationMs: 700 },
    wave_cross: { color: 0x79d4ff, durationMs: 700 },
    wave_inner: { color: 0xa4e9ff, durationMs: 600 },
    ...deepTideAreaVisuals,
    sound: { color: 0xfff1c8, durationMs: 420 },
    slash: { color: 0xffe6d0, durationMs: 320 },
    gold: { color: 0xffcc68, durationMs: 700 },
    gold_drop: { color: 0xffe5a3, durationMs: 520 },
    gold_dash: { color: 0xe6b83e, durationMs: 900 },
    dark: { color: 0x82516e, durationMs: 420 },
    shadow_smoke: { color: 0x59334e, durationMs: 320 },
    blaze: { color: 0xff7045, durationMs: 1380 },
    blaze_cone: { color: 0xff7026, durationMs: 1220 },
    blaze_line: { color: 0xff6f2f, durationMs: 870 },
    ...festivalAreaVisuals,
    charge: { color: 0xece4bc, durationMs: 980 },
    venom: { color: 0x84ce44, durationMs: 420 },
    shaman: { color: 0xc47aff, durationMs: 520 },
    shaman_line: { color: 0xb675ee, durationMs: 660 },
    seismic: { color: 0xd8af80, durationMs: 420 },
    thunder: { color: 0x91d9ff, durationMs: 520 },
    rose: { color: 0xe8a052, durationMs: 520 },
    jade_line: { color: 0xbff5de, durationMs: 1020 },
    wash: { color: 0xc1efff, durationMs: 380 },
    arrows: { color: 0xd7b5a7, durationMs: 360 },
    guards: { color: 0xe2c290, durationMs: 420 },
  } as const;
  /** 尚在場景播放飛行動畫的首領事件。 */
  type BossFlightEvent = Extract<BattleEvent, { type: 'boss_bubble' | 'boss_ember' | 'boss_festival_projectile' }>;

  // 選卡時約每 33 ms 繪製一次背景。容許 0.5 ms 的影格時間捨入誤差。
  const PICKER_RENDER_INTERVAL_MS = 1000 / 30 - 0.5;
  // 進場最長 460 毫秒。該期間降低已暫停場景的繪製頻率，讓卡面優先合成。
  const PICKER_ENTRY_MS = 460;
  const PICKER_ENTRY_RENDER_INTERVAL_MS = 1000 / 12 - 0.5;

  /**
   * 戰鬥 3D 場景：地圖、玩家紙娃娃、怪物、投射物、區域、掉落、紅圈預警、
   * 傷害浮字與鏡頭跟隨／震動。只讀取 BattleState 與 drainEvents 的事件，不改變模擬狀態。
   */
  class BattleScene {
    private readonly viewport: BattleViewport;
    private readonly world: WorldRenderer;
    private readonly spriteBatches: BattleSpriteBatches;
    private readonly terrain: TerrainRenderer;
    /** 查詢地面特效所用的場景高度。 */
    private readonly groundHeightAt = (x: number, z: number): number => this.terrain.heightAt(x, z);
    playNativeMonsterSound?: (id: string) => void;
    private readonly projectileBatch = new ProjectileBatch();
    private readonly batchPoints: BattleProjectileState[] = [];
    private readonly projectileMeshes = new Map<number, EffectMesh>();
    private zoneMeshes = new Map<number, EffectMesh>();
    private readonly fxLayer = new THREE.Group();
    private readonly effectLayer: InstanceType<typeof BattleSceneEffects>;
    private readonly hitFeedback = new BattleHitFeedback();
    private readonly hitSparks: BattleHitSparks;
    private lastWorldElapsedMs?: number;
    private deathFadeTimeMs = 0;
    private pickerCanSkipNextFrame = false;
    private pickerOpenedAtMs?: number;
    private pendingVisibleFrameMs = 0;
    private readonly mageVisuals: InstanceType<typeof MageSkillVisuals>;
    private readonly mapTorches?: InstanceType<typeof MapTorchVisuals>;
    private readonly castBars: BattleCastBars;
    private readonly castVisuals: InstanceType<typeof BattleCastVisuals>;
    private bowTexture?: THREE.DataTexture;
    private rodTexture?: THREE.DataTexture;
    private readonly pierceVisuals: PierceVisuals;
    private slowVisuals?: RoomSlowVisuals;
    private concentration?: ConcentrationVisuals;
    private ironwallVisuals?: IronwallBashVisuals;
    private pierceTimeMs = 0;
    private fxOpacity = DEFAULT_PREFERENCES.fxOpacity;
    private fxQuality = DEFAULT_PREFERENCES.fxQuality;
    private readonly bossFlights = new Map<EffectMesh, { event: BossFlightEvent; ageMs: number }>();
    private readonly rangedSprites = new Map<SpriteBillboard, { asset: SpriteAsset; ageMs: number; playbackRate: number }>();
    private readonly vendingViews = new Map<number, {
      billboard: SpriteBillboard;
      ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
    }>();
    private vendingAsset?: SpriteAsset;
    private vendingAssetLoad?: Promise<void>;
    private readonly hitPrograms: Promise<void>;
    private readonly damageNumbers: BattleSceneDamageNumbers;
    private readonly camera: BattleCamera;
    private readonly bossVisuals: InstanceType<typeof BattleBossVisuals>;
    private readonly monsterVisuals: InstanceType<typeof BattleMonsterVisuals>;
    private readonly playerVisuals: InstanceType<typeof BattlePlayerVisuals>;
    private readonly pickups: InstanceType<typeof BattlePickupVisuals>;
    private multiCastRemainingMs = 0;
    private multiCastCount?: 3 | 4;
    private multiCastWidth = 0;
    private multiCastHeight = 0;
    /** 泡泡文字翻譯器（頁面可覆寫為目前語系）。 */
    translator: Translator = formatTranslation;
    private readonly storyMarkers: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>[] = [];
    private readonly projVec = new THREE.Vector3();
    private readonly shotDirection = new THREE.Vector3();
    private readonly camFwd = new THREE.Vector3();
    private lastTime: number | null = null;
    private visualTimeMs?: number;
    private readonly reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
    private stageView?: StageView;
    private activeThemeId: string | null = null;
    private disposed = false;
    private readonly monsterHpOverlay?: InstanceType<typeof MonsterHpOverlay>;

    /** 建立戰鬥的世界與繪製資源。地圖可透過 ready 等待。 */
    constructor(
      private readonly canvas: HTMLCanvasElement,
      private readonly manifest: AssetManifest,
      private readonly mapId: string,
      private readonly damageNumberOptions: BattleSceneDamageNumberOptions,
      size = { width: 4096, height: 4096 },
      rendererOptions?: WorldRendererOptions,
      monsterHpCanvas?: HTMLCanvasElement,
      private readonly multiCastNotice?: HTMLElement,
    ) {
      const mapUrl = resolveManifestMapUrl(manifest, mapId) ?? `maps/${mapId}/map.json`;
      const mapRoot = mapUrl.slice(0, mapUrl.lastIndexOf('/') + 1);
      this.viewport = new BattleViewport(canvas, {
        mapRoot, worldWidth: size.width, worldHeight: size.height,
      }, rendererOptions);
      this.world = this.viewport.world;
      this.terrain = this.viewport.terrain;
      this.camera = this.viewport.camera;
      this.spriteBatches = this.viewport.sprites;
      this.bossVisuals = new BattleBossVisuals(this.world.sceneRef, canvas, this.groundHeightAt);
      this.monsterVisuals = new BattleMonsterVisuals(this.world.sceneRef, this.world.cameraRef, manifest, {
        spriteBatches: this.spriteBatches,
        hitFeedback: this.hitFeedback,
        groundHeight: this.groundHeightAt,
        cameraYaw: () => this.camera.yaw,
        hasFrozenMonsterArt: () => this.mageVisuals.hasFrozenMonsterArt(),
        recoilDistance: (x, y, z, impact) => this.monsterRecoilDistance(x, y, z, impact),
        playWalkSound: (id) => this.playNativeMonsterSound?.(id),
      });
      this.monsterHpOverlay = monsterHpCanvas && new MonsterHpOverlay(monsterHpCanvas);
      this.world.sceneRef.add(this.fxLayer);
      this.effectLayer = new BattleSceneEffects(
        this.world.sceneRef, this.fxLayer, this.groundHeightAt, (key) => this.translator(key),
      );
      this.hitSparks = new BattleHitSparks(this.world.sceneRef);
      this.pierceVisuals = new PierceVisuals(this.fxLayer, this.world.cameraRef, this.groundHeightAt);
      this.damageNumbers = damageNumberOptions.create(
        this.world.sceneRef, manifest, (x, y) => this.terrain.heightAt(x, y),
        this.monsterHpOverlay?.available, this.spriteBatches,
      );
      this.castBars = new BattleCastBars(this.world.sceneRef);
      this.castVisuals = new BattleCastVisuals(this.world.sceneRef, manifest, (x, y) => this.terrain.heightAt(x, y));
      this.mageVisuals = new MageSkillVisuals(
        this.fxLayer, manifest, (x, y) => this.terrain.heightAt(x, y), this.world.cameraRef,
        () => Boolean(this.reducedMotion?.matches) || this.fxQuality === 'low',
      );
      this.hitPrograms = this.prepareHitPrograms();
      if (stageArt(mapId)?.mapFirePoints) {
        this.mapTorches = new MapTorchVisuals(this.fxLayer, manifest, (x, y) => this.terrain.heightAt(x, y));
      }
      this.playerVisuals = new BattlePlayerVisuals(
        this.world.sceneRef, this.world.cameraRef, manifest, (x, y) => this.terrain.heightAt(x, y),
        () => this.camera.yaw, () => this.reducedMotion?.matches ?? false,
        this.world.rendererRef, () => this.fxQuality === 'low',
      );
      this.pickups = new BattlePickupVisuals(
        this.world.sceneRef, this.world.cameraRef, manifest, (x, y) => this.terrain.heightAt(x, y),
      );
    }

    /** 即時套用畫面與震動偏好。省略的暴擊開關沿用目前設定。 */
    applyDisplaySettings(
      preferences: Pick<PlayerPreferences, 'screenShake' | 'fxOpacity'> &
        Partial<Pick<PlayerPreferences,
          'damageNumbers' | 'damageNumberScale' | 'straightNumbers' | 'comboSummaryOnly' | 'fxQuality' | 'numberDisplay' | 'criticalScreenShake' | 'criticalVibration'>>,
    ): void {
      this.damageNumbers.applySettings(preferences);
      this.camera.applyShakeSettings(preferences);
      this.fxQuality = preferences.fxQuality ?? this.fxQuality;
      if (this.fxOpacity === preferences.fxOpacity) return;
      this.fxOpacity = preferences.fxOpacity;
      this.effectLayer.setOpacity(this.fxOpacity);
    }

    /** 預先建立命中繪製管線。地圖仍在載入時才可借用共用材質及繪製範圍。 */
    private async prepareHitPrograms(): Promise<void> {
      const renderer = this.world.rendererRef;
      if (!renderer.compileAsync) return;
      const lens = this.mageVisuals.prepareHitLens();
      const sparks = this.hitSparks.shaderSource;
      try {
        const pierce = this.pierceVisuals.shaderSource;
        const sources = lens ? [sparks, pierce, lens] : [sparks, pierce];
        await Promise.all(sources.map(source =>
          renderer.compileAsync(source, this.world.cameraRef, this.world.sceneRef)));
        // 沒有地形的場次可能不等 ready 便開始，不能再借用正在播放的材質。
        if (!this.disposed && lens && this.lastTime === null) {
          warmHitDraw(renderer, this.world.sceneRef, sparks, lens, pierce);
        }
      } catch {
        // 預編譯只是暖機，失敗時仍交給正式渲染處理。
      }
    }

    /** 在試玩畫布顯示前提交一次重槌材質，避免首次接觸等待 GPU 編譯。 */
    preloadIronwall(state: BattleState): void {
      const { x, y, facingX, facingY } = state.player;
      const landing = { x: x + facingX * 65, y: y + facingY * 65 };
      const timing = { deltaMs: 16, speed: 1 };
      this.render(state, [{
        type: 'fx', fx: 'fx_ironwall_throw', x, y, radius: 40, targetX: landing.x, targetY: landing.y,
      }], undefined, timing);
      this.render(state, [
        { type: 'fx', fx: 'fx_ironwall_land', ...landing, radius: 55 },
        { type: 'fx', fx: 'fx_ironwall_chip', ...landing, radius: 22, targetX: landing.x + 35, targetY: landing.y },
      ], undefined, timing);
      this.ironwallVisuals?.clear();
    }

    /** 在載入畫面提交槍痕及粒子材質。清除圖形後保留已編譯的材質。 */
    preloadTrident(state: BattleState): void {
      const { x, y, facingX, facingY } = state.player;
      this.render(state, [{
        type: 'fx', fx: 'fx_trident_lance', x, y, radius: 25, angle: 0,
        targetX: x + facingX * 65, targetY: y + facingY * 65,
      }], undefined, { deltaMs: 16, speed: 1 });
      this.pierceVisuals.clear();
    }

    /** 等待地圖、掉落物、命中材質及浮字素材就緒。 */
    get ready(): Promise<void> {
      return Promise.all([this.viewport.ready, this.pickups.ready, this.damageNumbers.ready, this.hitPrograms]).then(() => undefined);
    }

    /** 在地形可用時查詢行走格，供單局模擬使用。 */
    isWalkable(x: number, y: number): boolean {
      return this.terrain.isWalkable(x, y);
    }

    /** 切換無盡之塔多主題地形（對齊原作 Xz.setTheme -> world3d.setGroundTheme / setArenaTheme）。 */
    async setTerrainTheme(themeId: string): Promise<boolean> {
      if (this.disposed) return false;
      this.activeThemeId = themeId;
      return this.terrain.setTheme(themeId);
    }

    /** 更新劇情地面標記，重用現有網格。 */
    showStoryTargets(points: readonly { x: number; y: number; warp?: boolean }[]): void {
      for (const [index, point] of points.entries()) {
        let marker = this.storyMarkers[index];
        if (!marker) {
          marker = new THREE.Mesh(
            new THREE.RingGeometry(42, 49, 28),
            new THREE.MeshBasicMaterial({ color: 0xffce62, side: THREE.DoubleSide }),
          );
          marker.rotation.x = -Math.PI / 2;
          this.world.sceneRef.add(marker);
          this.storyMarkers[index] = marker;
        }
        marker.visible = true;
        marker.material.color.setHex(point.warp ? 0x91bdff : 0xffce62);
        marker.position.set(point.x, (this.terrain.heightAt(point.x, point.y)) + 3, point.y);
      }
      for (const marker of this.storyMarkers.slice(points.length)) marker.visible = false;
    }

    /** 更新玩家紙娃娃外觀。快速切換時只接受最後一次載入結果。 */
    setPlayerLook(
      look: CharacterLook, parts: PaperdollEquipmentLook, petId?: string, falcon = false,
    ): Promise<void> {
      return this.playerVisuals.setPlayerLook(look, parts, petId, falcon);
    }

    /** 在首幀前建立本關卡的素材與效果層。 */
    mountStageView(create: StageModule['view']): void {
      if (!create || this.stageView) return;
      this.stageView = create({
        cameraYaw: () => this.camera.yaw,
        hideTerrain: () => this.terrain.hide(),
        scene: this.world.sceneRef,
        manifest: this.manifest,
        loadPaperdoll: (look, parts) => loadBattlePaperdollAppearance(this.manifest, look, parts),
        heightAt: (x, y) => this.terrain.heightAt(x, y),
      });
    }

    /** 依狀態與事件渲染場景。選卡時降低背景繪製頻率，仍立即呈現事件並累計化光時間。 */
    render(
      state: BattleState,
      events: readonly BattleEvent[],
      storyFrame?: StoryFrame,
      timing?: { readonly deltaMs: number; readonly speed: number; readonly visibleFrameMs?: number; readonly alpha?: number;
        readonly melee?: MeleeContactPose; readonly contactTargets?: Pick<WeakMap<BattleEvent, number>, 'get'>;
        readonly lootOrigins?: ReadonlyMap<number, Extract<BattleEvent, { type: 'monster_die' }>>;
        readonly presentingLoot?: boolean;
        readonly onDeathPoses?: (isDrawn: (monsterId: number) => boolean) => void },
    ): void {
      if (this.disposed) return;
      const timestamp = performance.now();
      const fallbackDelta = this.lastTime === null ? 0 : Math.max(0, Math.min(100, timestamp - this.lastTime));
      this.lastTime = timestamp;
      const frameMs = timing?.deltaMs ?? fallbackDelta;
      const hidden = Boolean(globalThis.document?.hidden);
      if (!hidden) this.pendingVisibleFrameMs += timing?.visibleFrameMs ?? frameMs;
      const pickerPaused = state.phase === BattlePhase.Picker && frameMs === 0 && timing?.visibleFrameMs !== undefined;
      this.pickerOpenedAtMs = pickerPaused ? this.pickerOpenedAtMs ?? timestamp : undefined;
      const pickerEntering = this.pickerOpenedAtMs !== undefined && timestamp - this.pickerOpenedAtMs < PICKER_ENTRY_MS;
      const pickerInterval = pickerEntering && !this.monsterVisuals.hasDeathFades && !this.hitSparks.active
        ? PICKER_ENTRY_RENDER_INTERVAL_MS : PICKER_RENDER_INTERVAL_MS;
      if (pickerPaused && !timing?.presentingLoot && !timing?.lootOrigins?.size && this.pickerCanSkipNextFrame && events.length === 0
        && this.pendingVisibleFrameMs < pickerInterval) return;
      // 事件當幀與下一幀都要繪製，讓新開始化光的怪物立即開始淡出。
      this.pickerCanSkipNextFrame = pickerPaused && events.length === 0;
      const visibleFrameMs = this.pendingVisibleFrameMs;
      this.pendingVisibleFrameMs = 0;
      const deltaMs = frameMs * (timing?.speed ?? 1);
      const dtSec = deltaMs / 1000;
      const now = (this.visualTimeMs ?? timestamp) + deltaMs;
      this.visualTimeMs = now;
      this.effectLayer.expire(now);

      this.bossVisuals.renderInkVignette(state.monsters.some((monster) => monster.bossInkVision));
      const cinematicPlayer = storyFrame?.player;
      const player = cinematicPlayer ? {
        ...state.player, ...cinematicPlayer, vx: 0, vy: 0, moving: false, attackAnimMs: 0, castAnimMs: 0,
      } : state.player;
      const reducedMotion = this.reducedMotion?.matches ?? false;
      this.viewport.render({
        scene: state, events, story: storyFrame, alpha: timing?.alpha ?? 1, renderDeltaMs: frameMs,
        timestamp, visualTimeMs: now, visualDeltaMs: deltaMs, reducedMotion, hidden,
      }, ground => {
        const themeId = state.endless?.themeId;
        if (themeId && themeId !== this.activeThemeId) {
          void this.setTerrainTheme(themeId).catch(() => undefined);
        }

        this.playerVisuals.recordHitFeedback(events, now);
        const visibleState = cinematicPlayer ? {
          ...state, player, storyActor: undefined, monsters: [], pickups: [], projectiles: [], zones: [], vendingMachines: [],
        } : state;
        const hideCosmetics = reducedMotion || Boolean(cinematicPlayer);
        const physicsPaused = state.phase !== BattlePhase.Running || hidden;
        const elapsedMs = state.wave?.elapsedMs ?? 0;
        const rewound = (this.lastWorldElapsedMs ?? 0) > elapsedMs;
        this.pickups.preparePhysics(hideCosmetics, physicsPaused, rewound);
        if (hideCosmetics || rewound) {
          this.monsterVisuals.clearDeathFades();
        }
        // 選卡會停住戰鬥畫面上的其他特效。已死亡怪物仍依可見影格化光。
        if (!hidden && state.phase !== BattlePhase.Paused &&
            (state.phase === BattlePhase.Running || state.phase === BattlePhase.Picker || timing?.presentingLoot)) {
          this.deathFadeTimeMs += visibleFrameMs;
        }
        this.lastWorldElapsedMs = elapsedMs;
        this.pickups.stepPhysics(frameMs / 1000, hideCosmetics, physicsPaused);
        const deaths = hideCosmetics || hidden ? [] : events.filter((event) => event.type === 'monster_die');
        for (const death of deaths) this.monsterVisuals.beginMonsterDeathFade(death, this.deathFadeTimeMs);
        if (cinematicPlayer) this.hitFeedback.clear();
        const sparks = this.hitFeedback.consume(visibleState, cinematicPlayer ? [] : events, timestamp, reducedMotion, timing?.contactTargets);
        for (const spark of sparks) {
          this.hitSparks.add(spark, this.terrain.heightAt(spark.x, spark.y), timestamp);
        }
        this.hitSparks.update(timestamp, this.fxOpacity);
        this.playerVisuals.recordCloak(events, elapsedMs, rewound);
        if (rewound) this.damageNumbers.clearNumbers();
        this.playerVisuals.render(visibleState, ground, now, events, Boolean(cinematicPlayer), cinematicPlayer ? undefined : timing?.melee);
        const warningActive = visibleState.monsters.some(monster => monster.bossTelegraphs?.length);
        if (rewound || cinematicPlayer || player.dead) {
          this.pierceVisuals.clear();
          this.ironwallVisuals?.clear();
        } else if (physicsPaused) {
          this.pierceVisuals.pause(events);
        } else {
          this.pierceTimeMs += deltaMs;
          const moving = player.moving && (player.vx !== 0 || player.vy !== 0);
          const direction = paperdollDirection(moving ? player.vx : player.facingX, moving ? player.vy : player.facingY);
          this.pierceVisuals.render(events, this.pierceTimeMs, direction, this.playerVisuals,
            this.fxOpacity * (warningActive ? 0.62 : 1), this.fxQuality, reducedMotion);
        }
        this.castBars.render(cinematicPlayer || player.dead ? [] : (player.skills ?? []),
          this.world.cameraRef, player.x, ground, player.y, deltaMs,
          cinematicPlayer || player.dead ? undefined : storyFrame?.mechanism?.progress);
        this.monsterVisuals.renderMonsters(visibleState, now, timestamp, reducedMotion, this.deathFadeTimeMs);
        timing?.onDeathPoses?.(id => this.monsterVisuals.hasPresentedDefeat(id));
        this.mageVisuals.syncFrozenMonsters(visibleState.monsters, this.fxOpacity);
        this.mageVisuals.updatePlayerPoint(player);
        this.mageVisuals.syncSkillProjectiles(visibleState.projectiles, this.fxOpacity);
        this.renderProjectiles(visibleState);
        const skillVisualDt = visibleState.phase === BattlePhase.Running ? dtSec * 1000 : 0;
        if (cinematicPlayer || player.dead) this.castVisuals.clear();
        else this.castVisuals.render(player.skills ?? [], player.x, player.y, skillVisualDt, this.fxOpacity);
        this.mapTorches?.render(this.terrain.firePoints, player, this.world.cameraRef, skillVisualDt, this.fxOpacity);
        this.mageVisuals.syncWalls(visibleState.zones, skillVisualDt, this.fxOpacity);
        this.mageVisuals.syncSightOrbs(visibleState.zones, this.fxOpacity);
        this.mageVisuals.syncSkillZones(visibleState.zones, this.fxOpacity);
        this.renderZones(visibleState);
        this.renderVending(visibleState);
        this.pickups.render(visibleState.pickups, deaths, now, reducedMotion, timing?.lootOrigins);
        this.bossVisuals.render(visibleState, this.fxOpacity);
        this.damageNumbers.beginFrame(frameMs);
        const slowMs = state.roomCombat && !cinematicPlayer && !player.dead ? roomSlowRemaining(player) : 0;
        if (slowMs > 0) this.slowVisuals ??= new RoomSlowVisuals(this.fxLayer);
        this.slowVisuals?.update(player.x, player.y, ground, slowMs, reducedMotion, this.fxOpacity);
        if (rewound) this.concentration?.clear();
        this.renderEvents(events, visibleState, timestamp);
        if (cinematicPlayer || player.dead) {
          this.concentration?.clear();
        } else {
          // 續玩可直接帶入有效的增益，不重播施放波紋。
          const focused = player.buffs?.some(buff => buff.id === 'agiDex' && buff.remainingMs > 0) ?? false;
          if (focused || this.concentration) {
            this.concentrationEffect().update(player.x, player.y, state.roomCombat?.layout.tileSize ?? CELL_SIZE,
              focused, physicsPaused ? 0 : deltaMs, this.fxOpacity * (warningActive ? 0.62 : 1),
              reducedMotion, this.fxQuality === 'low');
          }
        }
        if (player.ironwallShield) this.ironwallVisuals ??= new IronwallBashVisuals(this.fxLayer, this.groundHeightAt,
              () => this.fxQuality, this.world.cameraRef, () => this.mageVisuals.ironwallStoneTexture());
        this.ironwallVisuals?.update(player, skillVisualDt, this.fxOpacity, reducedMotion,
          Boolean(timing?.melee && !timing.melee.contact && !timing.melee.recovery), warningActive);
        this.stageView?.render(storyFrame, this.world.cameraRef, this.fxOpacity, dtSec * 1000);
        this.updateBossFlights(deltaMs, state);
        this.updateRangedSprites(dtSec * 1000);
        this.mageVisuals.update(skillVisualDt, this.fxOpacity);

        const numberCamera = this.world.cameraRef;
        const focalLengthPx = this.camera.height / (2 * Math.tan(numberCamera.fov * Math.PI / 360));
        this.damageNumbers.update(reducedMotion, numberCamera.matrixWorld, elapsedMs, focalLengthPx, this.camera.liftScale);
        this.renderCombatOverlay(visibleState);
        if (cinematicPlayer || player.dead) this.multiCastRemainingMs = 0;
        this.renderMultiCastNotice(
          player, ground, state.phase === BattlePhase.Running ? frameMs : 0,
          cinematicPlayer || player.dead ? [] : events,
        );

        this.effectLayer.updateSpeech(state, dtSec);
      });
    }

    /** 同步渲染器與投影使用的實際顯示範圍。 */
    resize(width: number, height: number): void {
      this.viewport.resize(width, height);
    }

    /** 螢幕像素 → 地面世界點（原作 world3d.pickGround：射線交 y=0 平面）。 */
    pickGround(screenX: number, screenY: number): { x: number; y: number } | null {
      return this.disposed ? null : this.camera.pickGround(screenX, screenY);
    }

    /** 回傳地面技能範圍的畫面位置與尺寸，不套用角色血條的高度偏移或比例上限。 */
    projectGroundCircle(x: number, y: number, radius: number) {
      return this.disposed ? null : this.camera.projectGroundCircle(x, y, radius);
    }

    /** 已載入的可行走格（委派 terrain，含 origin 偏移）。 */
    walkGrid(): WalkGrid | null {
      return this.terrain.walkGrid();
    }

    /**
     * 依原作 `placePlayerBar()` 將玩家腳下座標投影至螢幕像素與像素縮放比，
     * 供 HUD 顯示角色腳下綠色 HP 條（對齊 `scaleAt` / `project`）。
     */
    projectPlayerFeet(playerX: number, playerY: number): { x: number; y: number; scale: number } | null {
      const ground = this.terrain.heightAt(playerX, playerY);
      const projected = this.camera.projectHudAnchor(playerX, ground, playerY);
      if (!projected) return null;
      return {
        x: Math.round(projected.x),
        y: Math.round(projected.y + 8 * projected.scale),
        scale: Math.max(0.8, Math.min(2.2, projected.scale)),
      };
    }

    /** 取得玩家移動換算所用的鏡頭方位。 */
    get yaw(): number {
      return this.camera.yaw;
    }

    /** 原作 zoomBy：log 倍率乘 1.1，夾在 0..1。 */
      zoomBy(logFactor: number): void {
      this.camera.zoomBy(logFactor);
    }

    /** 原作滾輪：zoomBy(Math.exp(-deltaY * 0.001))。 */
      wheelZoom(deltaY: number): void {
      this.camera.wheelZoom(deltaY);
    }

    /** 一次性旋轉量（雙指，弧度）。 */
      rotateBy(delta: number): void {
      this.camera.rotateBy(delta);
    }

    /** 右鍵拖曳：原作 targetYaw -= dx * 0.005。 */
      rotateDrag(dx: number): void {
      this.camera.rotateDrag(dx);
    }

    /** Q/E 與手把右搖桿：原作 targetYaw += s * dt * 1.3。 */
      rotateAxis(axis: number, dtSec: number): void {
      this.camera.rotateAxis(axis, dtSec);
    }

    /** 回收場景網格與貼圖。畫布不再使用時也可釋放 WebGL context。 */
    dispose(options?: { readonly releaseContext?: boolean }): void {
      if (this.disposed) return;
      this.disposed = true;
      this.stageView?.dispose();
      this.mageVisuals.dispose();
      this.pierceVisuals.dispose();
      this.ironwallVisuals?.dispose();
      this.slowVisuals?.dispose();
      this.concentration?.dispose();
      this.mapTorches?.dispose();
      this.castBars.dispose();
      this.castVisuals.dispose();
      this.rodTexture?.dispose();
      this.bowTexture?.dispose();
      this.hitFeedback.clear();
      this.hitSparks.dispose();
      for (const marker of this.storyMarkers) {
        marker.removeFromParent();
        marker.geometry.dispose();
        marker.material.dispose();
      }
      this.playerVisuals.dispose();
      this.monsterVisuals.dispose();
      this.pickups.dispose();
      this.projectileBatch.dispose();
      this.projectileMeshes.clear();
      this.effectLayer.dispose();
      this.fxLayer.removeFromParent();
      this.bossVisuals.dispose();
      this.damageNumbers.dispose();
      if (this.multiCastNotice) this.multiCastNotice.hidden = true;
      for (const billboard of this.rangedSprites.keys()) billboard.dispose();
      this.rangedSprites.clear();
      for (const id of this.vendingViews.keys()) this.removeVending(id);
      this.viewport.dispose(options);
    }

    /** 在場景可互動前準備刺客天賦的命中材質。 */
    preloadAssassinTalents(): Promise<void> {
      return this.mageVisuals.preloadAssassinTalents(this.world.rendererRef, this.world.sceneRef);
    }

    /** 為冰牢試玩預先準備地形上的共享模型，不延後開戰。 */
    preloadIcePrison(): void {
      this.mageVisuals.preloadIcePrison();
    }

    /** 讓魔法書用實際渲染地表而非碰撞高度，背景下載不阻塞進場。 */
    preloadDoublePage(): void {
      this.mageVisuals.preloadDoublePage((...bounds) => this.terrain.surfaceCeiling(...bounds));
    }

    /** 在完成本格繪製後取出共用音效播放器要播放的試玩音效。 */
    drainWizardCues(): ReturnType<InstanceType<typeof MageSkillVisuals>['drainWizardCues']> {
      return this.mageVisuals.drainWizardCues();
    }

    /** 預載戰場現有及登記的怪物素材。 */
    prepareMonsters(state: BattleState): Promise<void> {
      return this.monsterVisuals.prepareMonsters(state);
    }

    /** 投影浮字並重用場景提供的座標緩衝區。 */
    private readonly projectCombatNumber = (x: number, y: number, z: number, out?: ProjectedDamageNumber) =>
      this.camera.projectHudAnchor(x, y, z, out);

    /** 繪製在血條與攻擊特效上方的暴擊和累計浮字。 */
    private readonly drawCombatNumbers = (ctx: CanvasRenderingContext2D): void => {
      this.damageNumbers.draw(ctx, this.camera.width, this.camera.height, this.projectCombatNumber);
    };

    /** 將怪物頭頂血條、暴擊與累計傷害依序畫在場景上方。 */
    private renderCombatOverlay(state: BattleState): void {
      if (!this.monsterHpOverlay) return;
      const samples: MonsterHpSample[] = [];
      for (const monster of state.monsters) {
        const style = monsterHpStyle(monster);
        if (!style) continue;
        const view = this.monsterVisuals.readVisibleFrame(monster.id);
        if (!view) continue;
        const { x, z } = view.anchor;
        const anchor = this.camera.projectHudAnchor(x, this.terrain.heightAt(x, z), z);
        samples.push({ monster, anchor, style, height: view.height });
      }
      this.monsterHpOverlay.render(
        this.camera.width, this.camera.height, this.canvas.width, this.canvas.height, samples,
        this.drawCombatNumbers,
      );
    }

    /** 將畫面像素換算成沿受擊方向移動的世界距離。 */
    private monsterRecoilDistance(x: number, y: number, z: number, impact: MonsterImpactPose): number {
      const camera = this.world.cameraRef;
      const start = this.projVec.set(x, y, z).project(camera);
      const sx = start.x;
      const sy = start.y;
      const end = this.projVec.set(x + impact.directionX, y, z + impact.directionY).project(camera);
      const pixelsPerUnit = Math.hypot(
        (end.x - sx) * this.camera.width / 2,
        (end.y - sy) * this.camera.height / 2,
      );
      return pixelsPerUnit > 0.001 ? impact.recoilPixels / pixelsPerUnit : 0;
    }

    /** 在專用模型缺席時，繪製投射物的共用外觀並回收已消失的網格。 */
    private renderProjectiles(state: BattleState): void {
      const seen = new Set<number>();
      for (const projectile of state.projectiles) {
        if (this.mageVisuals.hasSkillProjectile(projectile.id)) continue;
        const bow = projectile.skillId === 'atk_bow' && projectile.owner === 'player';
        const rod = projectile.skillId === 'atk_rod' && projectile.owner === 'player';
        // 半透明光球必須與其他特效一起按深度排序。單枚光球沿用原網格即可。
        if (!bow && !rod && this.fxOpacity === 1 && state.projectiles.length > 1) {
          this.batchPoints.push(projectile);
          continue;
        }
        seen.add(projectile.id);
        let mesh = this.projectileMeshes.get(projectile.id);
        // 倒轉重播可能重用相同編號，但換成另一種外觀。
        const name = bow ? 'bow-projectile' : rod ? 'rod-projectile' : '';
        if (mesh && mesh.name !== name) {
          this.effectLayer.removeEffect(mesh);
          mesh = undefined;
        }
        if (!mesh) {
          if (bow || rod) {
            const geometry = bow ? createBowProjectileGeometry() : new THREE.PlaneGeometry(12, 12);
            const material = new THREE.MeshBasicMaterial({
              map: bow ? (this.bowTexture ??= createBowProjectileTexture()) : (this.rodTexture ??= createRodProjectileTexture()),
              transparent: true, depthWrite: false, depthTest: false,
              blending: bow ? THREE.NormalBlending : THREE.AdditiveBlending, toneMapped: false,
            });
            mesh = new THREE.Mesh(geometry, material);
            mesh.name = name;
            mesh.renderOrder = 12;
          } else {
            mesh = new THREE.Mesh(new THREE.SphereGeometry(6, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffdd88 }));
          }
          this.projectileMeshes.set(projectile.id, mesh);
          this.effectLayer.addEffect(mesh, this.visualTimeMs ?? 0);
        }
        if (bow || rod) {
          const camera = this.world.cameraRef;
          camera.getWorldDirection(this.camFwd);
          const tilt = Math.max(0.5, Math.hypot(this.camFwd.x, this.camFwd.z));
          const ground = this.terrain.heightAt(projectile.x, projectile.y);
          mesh.position.set(projectile.x, ground + 35 / tilt, projectile.y);
          mesh.quaternion.copy(camera.quaternion);
          if (bow) {
            // 俯視會壓縮地面縱軸。先把速度轉到鏡頭座標，再讓箭頭沿螢幕上的飛行方向旋轉。
            const direction = this.shotDirection.set(projectile.vx, 0, projectile.vy);
            if (!direction.lengthSq()) direction.set(Math.cos(projectile.angle), 0, Math.sin(projectile.angle));
            direction.transformDirection(camera.matrixWorldInverse);
            mesh.rotateZ(Math.atan2(direction.y, direction.x));
          }
        } else {
          mesh.position.set(projectile.x, 0, projectile.y);
        }
      }
      this.projectileBatch.render(this.fxLayer, this.batchPoints);
      this.batchPoints.length = 0;
      for (const [id, mesh] of this.projectileMeshes) {
        if (!seen.has(id)) {
          this.effectLayer.removeEffect(mesh);
          this.projectileMeshes.delete(id);
        }
      }
    }

    /** 當技能沒有專用精靈或特效時，繪製區域的地面圓圈。 */
    private renderZones(state: BattleState): void {
      const seen = new Set<number>();
      for (const zone of state.zones) {
        // 火焰之壁的火焰格只有火焰動畫，沒有地面範圍，所以仍畫出每格的地面圈。
        if (this.mageVisuals.hasSightOrb(zone.id) || this.mageVisuals.hasSkillZone(zone.id)) continue;
        seen.add(zone.id);
        let mesh = this.zoneMeshes.get(zone.id);
        if (!mesh) {
          const geometry = new THREE.RingGeometry(zone.radius * 0.85, zone.radius, 32);
          const material = new THREE.MeshBasicMaterial({
            color: zoneElementColor(zone.element),
            transparent: true,
            opacity: 0.35,
            side: THREE.DoubleSide,
            depthWrite: false,
          });
          mesh = new THREE.Mesh(geometry, material);
          mesh.rotation.x = -Math.PI / 2;
          this.zoneMeshes.set(zone.id, mesh);
          this.effectLayer.addEffect(mesh, this.visualTimeMs ?? 0);
        }
        const ground = this.terrain.heightAt(zone.x, zone.y);
        mesh.position.set(zone.x, ground + 0.5, zone.y);
      }
      for (const [id, mesh] of this.zoneMeshes) {
        if (!seen.has(id)) {
          this.effectLayer.removeEffect(mesh);
          this.zoneMeshes.delete(id);
        }
      }
    }

    /** soul QG：機器下落後顯示引誘範圍。模擬時間暫停時，演出一併暫停。 */
    private renderVending(state: BattleState): void {
      const machines = state.vendingMachines ?? [];
      for (const id of this.vendingViews.keys()) {
        if (!machines.some((machine) => machine.id === id)) this.removeVending(id);
      }
      if (machines.length === 0) return;

      this.vendingAssetLoad ??= this.monsterVisuals.ensureMonsterAsset('npc_vending').then((asset) => {
        this.vendingAsset = asset;
      }).catch(() => undefined);
      for (const machine of machines) {
        let view = this.vendingViews.get(machine.id);
        if (!view) {
          const billboard = new SpriteBillboard(document.createElement('canvas'));
          const ring = new THREE.Mesh(
            new THREE.RingGeometry(0.94, 1, 48),
            new THREE.MeshBasicMaterial({
              color: 0xffd26a, side: THREE.DoubleSide, transparent: true, depthWrite: false,
            }),
          );
          ring.rotation.x = -Math.PI / 2;
          this.fxLayer.add(billboard.object3d, ring);
          view = { billboard, ring };
          this.vendingViews.set(machine.id, view);
        }

        const { x, y, radius, ageMs, fallProgress, remainingMs } = machine;
        const ground = this.terrain.heightAt(x, y);
        const asset = this.vendingAsset;
        const frame = asset && spriteFrame(asset, 'idle', 0, 0);
        view.ring.visible = fallProgress >= 1;
        view.ring.position.set(x, ground + 2, y);
        view.ring.scale.setScalar(radius);
        view.ring.material.opacity = (0.35 + 0.15 * Math.sin(ageMs / 140)) * this.fxOpacity;
        view.billboard.object3d.visible = Boolean(frame);
        if (!asset || !frame) continue;
        const warning = Math.max(0, 1 - remainingMs / 1000);
        const wobble = Math.sin(ageMs / 18) * 3 * warning;
        view.billboard.object3d.position.set(x + wobble, ground + 2 + 220 * (1 - fallProgress ** 2), y);
        view.billboard.setTexture(asset.image);
        view.billboard.setFrame(frame);
        view.billboard.faceCamera(this.world.cameraRef);
      }
    }

    /** 釋放已離場的販賣機精靈、地面外圈與專屬材質。 */
    private removeVending(id: number): void {
      const view = this.vendingViews.get(id);
      if (!view) return;
      view.billboard.object3d.removeFromParent();
      view.billboard.dispose();
      view.ring.removeFromParent();
      view.ring.geometry.dispose();
      view.ring.material.dispose();
      this.vendingViews.delete(id);
    }

    /** 消費當幀戰鬥事件，建立各自獨立計時的演出。 */
    /** 把施放提示固定在玩家頭上，並在暴擊浮字進入同一位置時向上讓位。 */
    private renderMultiCastNotice(
      player: BattleState['player'], ground: number, deltaMs: number, events: readonly BattleEvent[],
    ): void {
      const notice = this.multiCastNotice;
      if (!notice) return;
      this.multiCastRemainingMs -= deltaMs;
      for (const event of events) {
        if (event.type !== 'multi_cast') continue;
        this.multiCastCount = event.count;
        this.multiCastRemainingMs = 950;
      }
      if (!this.multiCastCount || this.multiCastRemainingMs <= 0 || player.dead) {
        notice.hidden = true;
        return;
      }
      const anchor = this.camera.projectHudAnchor(player.x, ground + 112, player.y);
      if (!anchor) {
        notice.hidden = true;
        return;
      }
      const count = this.multiCastCount;
      const text = this.translator(count === 3 ? 'battle.multiCast.triple' : 'battle.multiCast.quadruple');
      const nextCount = String(count);
      if (notice.hidden || notice.textContent !== text || notice.dataset['count'] !== nextCount) {
        notice.hidden = false;
        notice.textContent = text;
        notice.dataset['count'] = nextCount;
        this.multiCastWidth = notice.offsetWidth;
        this.multiCastHeight = notice.offsetHeight;
      }
      const y = this.damageNumbers.clearNoticeY(anchor.x, anchor.y, this.multiCastWidth, this.multiCastHeight,
        this.projectCombatNumber);
      notice.style.transform = `translate3d(${Math.round(anchor.x)}px, ${Math.round(y)}px, 0) translate(-50%, -100%)`;
    }

    /** 首次施放或恢復增益時才建立共用粒子池。 */
    private concentrationEffect(): ConcentrationVisuals {
      return this.concentration ??= new ConcentrationVisuals(this.fxLayer, this.world.cameraRef, this.groundHeightAt);
    }

    /** 將本影格的事件分派至各戰鬥呈現層。 */
    private renderEvents(events: readonly BattleEvent[], state: BattleState, timestamp: number): void {
      for (const event of events) {
        if (event.type === 'damage' || event.type === 'heal') {
          if (isDirectMonsterHit(event)) this.mageVisuals.addImpact(event);
          this.damageNumbers.add(event, this.damageNumberOptions.color(event), timestamp, state.wave?.elapsedMs ?? 0, state.player.x);
        } else if (event.type === 'damage_number_echo') {
          this.damageNumbers.addEcho(event.series, event.targetId, state.wave?.elapsedMs ?? 0);
        } else if (event.type === 'fx') {
          if (event.fx === 'str_concentration') {
            this.concentrationEffect().cast();
            continue;
          }
          if ((event.fx === 'fx_arrow_rain_circle' || event.fx === 'fx_scatter_area') && event.durationMs) {
            this.castVisuals.addPersistent(event.x, event.y, event.radius, event.durationMs);
          }
          if (event.fx.startsWith('fx_ironwall_')) {
            this.ironwallVisuals ??= new IronwallBashVisuals(this.fxLayer, this.groundHeightAt,
              () => this.fxQuality, this.world.cameraRef, () => this.mageVisuals.ironwallStoneTexture());
            this.ironwallVisuals.add(event);
          } else {
            this.mageVisuals.add(event, state.player, this.playerVisuals.cart);
          }
          if (event.assassinEcho) this.playerVisuals.addAssassinEcho(event, this.visualTimeMs ?? timestamp);
          if (event.sprite) {
            void this.spawnRangedSprite(event.sprite, event.x, event.y, event.spriteOptions).catch(() => undefined);
          } else if (event.strKey) {
            this.effectLayer.spawnStrEffect(event.x, event.y, event.strKey, event.radius, this.visualTimeMs ?? 0, event.terrainOverlay);
          }
        } else if (this.stageView?.handleEvent(event)) {
          continue;
        } else if (event.type === 'castle_str') {
          this.effectLayer.spawnStrEffect(event.x, event.y, event.strKey, event.radius, this.visualTimeMs ?? 0);
        } else if (event.type === 'speech') {
          this.effectLayer.spawnSpeechBubble(event.x, event.y, event.textKey, event.durationMs ?? 1600, event.fadeMs ?? 300);
        } else if (event.type === 'boss_cast') {
          const boss = state.monsters.find((monster) => monster.id === event.monsterId);
          if (boss) this.effectLayer.spawnSpeechBubble(boss.x, boss.y, bossAttackLabelKey(event.nameKey), 1400, 300, boss);
        } else if (event.type === 'boss_area_fx') {
          const visual = BOSS_AREA_FX[event.style];
          const { color, durationMs } = visual;
          const opacity = 'opacity' in visual ? visual.opacity : 0.35;
          const mesh = new THREE.Mesh(bossAreaGeometry(event.area), new THREE.MeshBasicMaterial({
            color, opacity, transparent: true, side: THREE.DoubleSide, depthWrite: false,
          }));
          if (event.terrainOverlay) showAboveTerrain(mesh);
          placeBossArea(mesh, event.area, 2, this.groundHeightAt);
          this.effectLayer.addEffect(mesh, this.visualTimeMs ?? 0, durationMs, event.style === 'blaze' || event.style === 'blaze_cone');
        } else if (event.type === 'boss_bubble' || event.type === 'boss_ember' || event.type === 'boss_festival_projectile') {
          const ember = event.type === 'boss_ember';
          const color = festivalProjectileColor(event)
            ?? (ember ? (event.style === 'shaman' ? 0xb675ee : 0xff8a32) : 0x91deff);
          const geometry = new THREE.SphereGeometry(event.radius, 8, 6);
          const material = new THREE.MeshBasicMaterial({
            color, opacity: 'monsterId' in event ? 0.85 : 0.45, transparent: true, depthWrite: false,
          });
          const mesh = new THREE.Mesh(geometry, material);
          this.effectLayer.addEffect(mesh, this.visualTimeMs ?? 0, undefined, ember);
          this.bossFlights.set(mesh, { event, ageMs: 0 });
        }
      }
    }

    /** 在地形上播放單次精靈動畫。既有投射物沿用原大小與播放速度。 */
    private async spawnRangedSprite(
      spriteId: string, x: number, y: number, options: Extract<BattleEvent, { type: 'fx' }>['spriteOptions'],
    ): Promise<void> {
      const asset = await this.monsterVisuals.ensureMonsterAsset(spriteId);
      if (!asset || this.disposed) return;
      const billboard = new SpriteBillboard(document.createElement('canvas'));
      const floor = this.terrain.heightAt(x, y);
      billboard.object3d.position.set(x, floor + 2, y + 2);
      billboard.object3d.scale.setScalar(options?.scale ?? 1.15);
      billboard.object3d.visible = false;
      billboard.setTexture(asset.image);
      this.fxLayer.add(billboard.object3d);
      this.rangedSprites.set(billboard, { asset, ageMs: 0, playbackRate: options?.playbackRate ?? 2.2 });
    }

    /** 推進單次精靈動畫並回收播放完畢的材質。 */
    private updateRangedSprites(dtMs: number): void {
      for (const [billboard, effect] of this.rangedSprites) {
        const { asset, ageMs, playbackRate } = effect;
        const action = asset.data.actions['a0'];
        const frames = action?.dirs[0];
        const tick = Math.floor(ageMs * playbackRate / Math.max(1, action?.delay ?? 100));
        const entry = frames?.[tick];
        const frame = entry === undefined ? undefined : asset.data.frames[Array.isArray(entry) ? entry[0]! : entry];
        if (!frame) {
          billboard.object3d.removeFromParent();
          billboard.dispose();
          this.rangedSprites.delete(billboard);
          continue;
        }
        effect.ageMs += dtMs;
        billboard.setFrame(spriteFrameRect(frame));
        billboard.faceCamera(this.world.cameraRef);
        billboard.object3d.visible = true;
        (billboard.object3d.material as THREE.MeshBasicMaterial).opacity = this.fxOpacity;
      }
    }

    /** 依模擬時間移動並回收仍在播放的首領飛行特效。 */
    private updateBossFlights(dtMs: number, state: BattleState): void {
      for (const [mesh, flight] of this.bossFlights) {
        const { event } = flight;
        flight.ageMs += dtMs;
        const progress = flight.ageMs / event.durationMs;
        const sourceGone = 'monsterId' in event && !state.monsters.some((monster) => monster.id === event.monsterId);
        if (progress >= 1 || sourceGone) {
          this.effectLayer.removeEffect(mesh);
          this.bossFlights.delete(mesh);
        } else {
          const x = event.x + (event.targetX - event.x) * progress;
          const y = event.y + (event.targetY - event.y) * progress;
          const lift = event.type === 'boss_ember'
            ? event.height * (1 - progress)
            : event.radius + 14 + Math.sin(Math.PI * progress) * ('height' in event ? event.height : event.radius);
          mesh.position.set(x, (this.terrain.heightAt(x, y)) + lift, y);
          rotateFestivalProjectile(event, flight.ageMs, mesh.rotation);
        }
      }
    }
  }

  /** 依元素選擇通用地面區域的顯示色。 */
  function zoneElementColor(element?: string): number {
    switch (element) {
      case 'fire': return 0xff6633;
      case 'water': return 0x3399ff;
      case 'wind': return 0x66ffcc;
      case 'earth': return 0xcc9966;
      case 'holy': return 0xffffcc;
      case 'ghost': return 0x9966ff;
      default: return 0xcccccc;
    }
  }

  return { BattleScene };
}
