import { spriteFrame } from './sprite-frame';
import { composePaperdollLayers } from './paperdoll-layers';
import {
  PAPERDOLL_CAST_CYCLE_MS, PAPERDOLL_WALK_CYCLE_MS, PaperdollAnimationClock, hasPaperdollCombatMotion,
  paperdollAnimationFrame, paperdollDirection,
} from './paperdoll-animation';
import type * as THREE from 'three';
import { hasPlayerImpact, playerImpactPose } from '../effects/hit-feedback/player-hit-feedback';
import type { BattleEvent, BattlePlayerState, BattleState, CharacterLook } from '@game/presentation';
import { SpriteBillboard, placeUprightBillboard } from './sprite-billboard';
import { paperdollFrameRect, placePaperdollBillboard } from './paperdoll-billboard';
import type { AssetManifest } from '../resources/manifest.types';
import type { PaperdollEquipmentAssets, PaperdollEquipmentLook } from '../resources/paperdoll.types';
import type { SpriteAsset } from '../resources/sprite.types';
import type { BattleRenderServices } from '../scene/battle-render-services';
import type { bindBattleFalconFlights } from './battle-falcon-flights';

/** 戰鬥用角色外觀。獵鷹圖集可同時提供肩上與飛行影格。 */
export interface BattlePlayerAppearance {
  readonly body: SpriteAsset;
  readonly head?: SpriteAsset;
  readonly equipment?: PaperdollEquipmentAssets;
  readonly pet?: SpriteAsset;
  readonly falcon?: SpriteAsset;
}

/** 外觀載入的素材入口。測試可提供相同契約的載入器。 */
export interface BattlePaperdollLoaders {
  readonly loadSprite: (path: string, palette?: number) => Promise<SpriteAsset>;
  readonly loadEquipment: (
    manifest: AssetManifest,
    look: PaperdollEquipmentLook,
  ) => Promise<PaperdollEquipmentAssets>;
}

/** 綁定玩家與寵物的畫面依賴。各場景分別建立及釋放實例。 */
export function bindBattlePlayerVisuals(services: BattleRenderServices,
  layers: ReturnType<typeof bindBattleFalconFlights>) {
  const {
    loadPaperdollEquipment, loadPaperdollBodyAndHead, loadSpriteAsset, selectEquipmentAttackAction,
  } = services;
  const { BattleFalconFlights } = layers;

  /** 由戰鬥玩家速度或面向向量求八方向索引（原作 pU 方向表：0=南、2=西、4=北、6=東）。 */
  function battlePlayerDirection(
    player: Pick<BattlePlayerState, 'vx' | 'vy' | 'facingX' | 'facingY' | 'moving'>,
    yaw = 0,
  ): number {
    const moves = player.moving && (player.vx !== 0 || player.vy !== 0);
    return paperdollDirection(moves ? player.vx : player.facingX, moves ? player.vy : player.facingY, yaw);
  }

  /** 依戰鬥狀態決定角色動作。個人服裝缺少動態影格時，維持走路或備戰。 */
  function battlePlayerAction(
    player: Pick<BattlePlayerState, 'dead' | 'attackAnimMs' | 'castAnimMs' | 'moving'>,
    equipment?: PaperdollEquipmentAssets,
    pose?: { readonly body: SpriteAsset; readonly direction: number; readonly activeAction?: string },
  ): string {
    if (player.dead) return 'dead';
    const combatAction = pose?.activeAction ?? (player.attackAnimMs > 0
      ? selectEquipmentAttackAction(equipment) : player.castAnimMs > 0 ? 'cast' : undefined);
    if (combatAction && (!pose?.body.personalOutfit ||
      hasPaperdollCombatMotion(pose.body.data, combatAction, pose.direction))) return combatAction;
    if (player.moving) return 'walk';
    return equipment?.weapon || equipment?.shield ? 'ready' : 'idle';
  }

  /**
   * 依 manifest、角色外貌（含 cloth 染料、髮型與髮色）與紙娃娃裝備外觀載入戰鬥角色圖層素材。
   * 與廣場 PlazaScene.setPlayerLook 採用完全相同的調色盤與部件解析規則（對齊 bundle YV / Qs / Ta）。
   */
  async function loadBattlePaperdollAppearance(
    manifest: AssetManifest,
    look: CharacterLook,
    parts: PaperdollEquipmentLook,
    petId?: string,
    loaders: BattlePaperdollLoaders = {
      loadSprite: (path, palette = 0) => loadSpriteAsset(path, palette),
      loadEquipment: (m, l) => loadPaperdollEquipment(m, l),
    },
    falcon = false,
  ): Promise<BattlePlayerAppearance | null> {
    if (!manifest.characters.bodies[parts.bodyKey]?.[look.gender]) return null;
    const petPath = petId ? manifest.sprites[petId] : undefined;
    const optionalSprite = (path?: string) =>
      path ? loaders.loadSprite(path, 0).catch(() => undefined) : Promise.resolve(undefined);
    const [appearance, equipment, petAsset, falconAsset] = await Promise.all([
      loadPaperdollBodyAndHead(manifest, parts.bodyKey, look, loaders.loadSprite),
      loaders.loadEquipment(manifest, parts).catch(() => undefined),
      optionalSprite(petPath),
      optionalSprite(falcon ? manifest.characters.falcon : undefined),
    ]);
    return appearance ? { ...appearance, equipment, pet: petAsset, falcon: falconAsset } : null;
  }

  /** 管理玩家、寵物與獵鷹的場景呈現和最新外觀載入。 */
  /** 護盾泡泡的貼圖邊長。以程式繪製，不依賴素材包。 */
  const SHIELD_BUBBLE_SIZE = 96;

  /** 繪製半透明青色護盾泡泡：邊緣較亮的放射漸層加一圈細線。 */
  function drawShieldBubble(): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SHIELD_BUBBLE_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;
    const c = SHIELD_BUBBLE_SIZE / 2;
    const gradient = ctx.createRadialGradient(c, c, c * 0.35, c, c, c - 2);
    gradient.addColorStop(0, 'rgba(120, 214, 255, 0.06)');
    gradient.addColorStop(0.75, 'rgba(120, 214, 255, 0.22)');
    gradient.addColorStop(1, 'rgba(200, 240, 255, 0.55)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(c, c, c - 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(220, 246, 255, 0.9)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.beginPath();
    ctx.ellipse(c - c * 0.35, c - c * 0.45, c * 0.22, c * 0.1, -0.6, 0, Math.PI * 2);
    ctx.fill();
    return canvas;
  }

  class BattlePlayerVisuals {
    private shieldBubble?: SpriteBillboard;
    private shieldCanvas?: HTMLCanvasElement;
    private readonly playerAnimation = new PaperdollAnimationClock();
    private falconFlights?: InstanceType<typeof BattleFalconFlights>;
    private playerPose?: { action: string; until: number };
    private previousAttackMs = 0;
    private previousCastMs = 0;
    // 遮擋順序會隨方向改變。以部位保存貼圖，避免轉向時兩個圖層互相重傳圖集。
    private readonly mirrorLayers = new Map<string, SpriteBillboard>();
    private readonly playerLayers = new Map<string, SpriteBillboard>();
    private readonly petBillboard = new SpriteBillboard(document.createElement('canvas'));
    private appearance: BattlePlayerAppearance | null = null;
    private lookKey = '';
    private lookRevision = 0;
    private storyHurtUntil = 0;
    private playerCloakUntilMs = 0;
    private playerImpactAtMs = Number.NEGATIVE_INFINITY;
    private disposed = false;

    /** 使用場景的鏡頭與素材。角色圖層在首次繪製時建立。 */
    constructor(
      private readonly scene: THREE.Scene,
      private readonly camera: THREE.PerspectiveCamera,
      private readonly manifest: AssetManifest,
      private readonly groundHeight: (x: number, y: number) => number | undefined,
      private readonly cameraYaw: () => number,
      private readonly reducedMotion: () => boolean,
    ) {
      this.petBillboard.object3d.visible = false;
      this.scene.add(this.petBillboard.object3d);
    }

    /** 提供技能特效需要的目前手推車素材。 */
    get cart(): SpriteAsset | undefined { return this.appearance?.equipment?.cart; }

    /** 記錄本幀玩家受擊與劇情受擊，供角色動作使用。 */
    recordHitFeedback(events: readonly BattleEvent[], now: number): void {
      if (events.some((event) => event.type === 'fx' && event.fx === 'fx_high_orc_impact')) {
        this.storyHurtUntil = now + 300;
      }
      if (hasPlayerImpact(events)) this.playerImpactAtMs = now;
    }

    /** 依戰鬥時鐘套用隱匿，並在倒轉時清除上一段影格的演出。 */
    recordCloak(events: readonly BattleEvent[], elapsedMs: number, rewound: boolean): void {
      if (rewound) this.playerCloakUntilMs = 0;
      for (const event of events) {
        if (event.type === 'fx' && event.fx === 'fx_cloaking') {
          this.playerCloakUntilMs = elapsedMs + (event.durationMs ?? 0);
        }
      }
      if (rewound) this.falconFlights?.clear();
    }

    /**
     * 載入玩家紙娃娃外觀（身體含染料、頭髮與髮色、頭飾／武器／盾牌／手推車外觀覆寫與隨行寵物）。
     * 規則與廣場 PlazaScene.setPlayerLook 及原作 main-B5fPZH1M.js (`YV` / `Qs` / `Ta`) 完全一致。
     */
    async setPlayerLook(
      look: CharacterLook,
      parts: PaperdollEquipmentLook,
      petId?: string,
      falcon = false,
    ): Promise<void> {
      const key = JSON.stringify([look, parts, petId, falcon]);
      if (this.lookKey === key) return;
      this.lookKey = key;
      const revision = ++this.lookRevision;
      try {
        const loaded = await loadBattlePaperdollAppearance(this.manifest, look, parts, petId, undefined, falcon);
        if (!this.disposed && revision === this.lookRevision && loaded) {
          this.appearance = loaded;
        }
      } catch {
        if (revision === this.lookRevision) this.lookKey = '';
      }
    }

    /** 繪製角色與依模擬位置活動的寵物。 */
    render(
      state: BattleState, ground: number, now: number, events: readonly BattleEvent[] = [], cinematic = false,
    ): void {
      const appearance = this.appearance;
      if (!appearance) return;
      const player = state.player;
      const { body, head, equipment, pet, falcon } = appearance;
      const direction = battlePlayerDirection(player, this.cameraYaw());
      const castStarted = player.castAnimMs > this.previousCastMs;
      const attackStarted = player.attackAnimMs > this.previousAttackMs;
      this.previousCastMs = player.castAnimMs;
      this.previousAttackMs = player.attackAnimMs;
      if (castStarted || attackStarted) {
        this.playerPose = {
          action: castStarted ? 'cast' : selectEquipmentAttackAction(equipment),
          until: now + PAPERDOLL_CAST_CYCLE_MS,
        };
      }
      const activePose = !player.dead && this.playerPose && now < this.playerPose.until ? this.playerPose : undefined;
      const action = now < this.storyHurtUntil ? 'hurt' : battlePlayerAction(player, equipment, {
        body, direction, activeAction: activePose?.action,
      });
      const oneShot = activePose?.action === action;
      const elapsed = this.playerAnimation.elapsed(action, now, oneShot && (castStarted || attackStarted));
      const duration = oneShot ? PAPERDOLL_CAST_CYCLE_MS : action === 'walk' ? PAPERDOLL_WALK_CYCLE_MS : undefined;
      const tick = paperdollAnimationFrame(body.data, action, direction, elapsed, duration, !oneShot && !player.dead);
      const reducedMotion = this.reducedMotion();
      const perched = !player.dead && !cinematic ? falcon : undefined;
      let layers = composePaperdollLayers(body, head, equipment, action, direction, tick,
        perched ? { asset: perched, elapsedMs: reducedMotion ? 0 : now } : undefined);
      if (perched && !reducedMotion) {
        this.falconFlights ??= new BattleFalconFlights(this.scene, (x, y) => this.groundHeight(x, y) ?? 0);
        const shoulder = layers.find((layer) => layer.role === 'falcon');
        if (this.falconFlights.render(state, perched, events, shoulder, this.camera, this.cameraYaw())) {
          layers = layers.filter((layer) => layer.role !== 'falcon');
        }
      } else {
        this.falconFlights?.clear();
      }
      const pose = playerImpactPose(
        now - this.playerImpactAtMs,
        player.dead || (this.reducedMotion()),
      );

      const opacity = !player.dead && (state.wave?.elapsedMs ?? 0) < this.playerCloakUntilMs ? 0.35 : 1;
      for (const billboard of this.playerLayers.values()) billboard.object3d.visible = false;
      for (let i = 0; i < layers.length; i++) {
        const { role, asset, entry, dx, dy } = layers[i]!;
        const frameData = asset.data.frames[entry[0]];
        if (!frameData) continue;
        let billboard = this.playerLayers.get(role);
        if (!billboard) {
          billboard = new SpriteBillboard(document.createElement('canvas'), 1);
          this.scene.add(billboard.object3d);
          this.playerLayers.set(role, billboard);
        }
        billboard.object3d.renderOrder = 3 + i;
        billboard.object3d.name = role;
        billboard.setTexture(asset.image);
        billboard.setFrame(paperdollFrameRect(frameData, dx, dy));
        placePaperdollBillboard(billboard.object3d, this.camera, player.x, ground, player.y, i);
        billboard.object3d.scale.x *= pose.scaleX;
        billboard.object3d.scale.y *= pose.scaleY;
        billboard.object3d.rotateZ(pose.roll);
        billboard.object3d.visible = true;
        const material = billboard.object3d.material as THREE.MeshBasicMaterial;
        material.color.setHex(pose.tint);
        material.opacity = opacity;
      }

      this.renderShield(player, ground, now, layers.length);
      this.renderMirror(state, now, cinematic);
      this.petBillboard.object3d.visible = false;
      const petPose = state.pet;
      if (pet && petPose && !player.dead) {
        const petAction = petPose.moving ? 'walk' : 'idle';
        const petDirection = paperdollDirection(petPose.facingX, petPose.facingY, this.cameraYaw());
        const petTick = paperdollAnimationFrame(pet.data, petAction, petDirection, now);
        const petFrame = spriteFrame(pet, petAction, petDirection, petTick);
        if (petFrame) {
          const { x, y } = petPose;
          this.petBillboard.setTexture(pet.image);
          this.petBillboard.setFrame(petFrame);
          // 與怪物相同：先換影格再直立擺位，換影格會重設縮放。
          placeUprightBillboard(this.petBillboard.object3d, this.camera, x,
            (this.groundHeight(x, y) ?? ground) + 2, y, 0);
          this.petBillboard.object3d.visible = true;
        }
      }
    }

    /** 有護盾時在角色身上罩一個會呼吸的青色泡泡，護盾消失即隱藏。 */
    private renderShield(player: BattlePlayerState, ground: number, now: number, layerCount: number): void {
      const active = player.shield > 0 && !player.dead;
      if (!this.shieldBubble) {
        if (!active) return;
        this.shieldCanvas = drawShieldBubble();
        this.shieldBubble = new SpriteBillboard(this.shieldCanvas, 0.85);
        this.scene.add(this.shieldBubble.object3d);
      }
      const bubble = this.shieldBubble;
      bubble.object3d.visible = active;
      if (!active) return;
      const half = SHIELD_BUBBLE_SIZE / 2;
      bubble.setTexture(this.shieldCanvas!);
      bubble.setFrame({ x: 0, y: 0, w: SHIELD_BUBBLE_SIZE, h: SHIELD_BUBBLE_SIZE, originX: half, originY: half + 22 });
      placeUprightBillboard(bubble.object3d, this.camera, player.x, ground, player.y, layerCount + 1);
      bubble.object3d.renderOrder = 4 + layerCount;
      const pulse = this.reducedMotion() ? 0 : Math.sin(now / 260) * 0.08;
      const material = bubble.object3d.material as THREE.MeshBasicMaterial;
      material.opacity = 0.8 + pulse;
    }

    /** 分身沿用玩家外觀與貼圖，按施放朝向獨立播放待機影格。淡出依單局時鐘暫停。 */
    private renderMirror(state: BattleState, now: number, cinematic: boolean): void {
      for (const layer of this.mirrorLayers.values()) layer.object3d.visible = false;
      const image = state.mirrorImage;
      if (!image || !this.appearance || cinematic || state.player.dead) return;
      const { body, head, equipment } = this.appearance;
      const { x, y, facingX, facingY, expiresMs, flashUntilMs } = image;
      const elapsed = state.wave.elapsedMs;
      const opacity = 0.6 * Math.min(1, 1 + (expiresMs - elapsed) / 250);
      if (opacity <= 0) return;
      const direction = paperdollDirection(facingX, facingY, this.cameraYaw());
      const tick = paperdollAnimationFrame(body.data, 'idle', direction, this.reducedMotion() ? 0 : now);
      const ground = this.groundHeight(x, y) ?? 0;
      const layers = composePaperdollLayers(body, head, equipment, 'idle', direction, tick);
      for (const [i, { role, asset, entry, dx, dy }] of layers.entries()) {
        const frame = asset.data.frames[entry[0]];
        if (!frame) continue;
        let layer = this.mirrorLayers.get(role);
        if (!layer) {
          layer = new SpriteBillboard(document.createElement('canvas'), 1);
          this.scene.add(layer.object3d);
          this.mirrorLayers.set(role, layer);
        }
        layer.setTexture(asset.image);
        layer.setFrame(paperdollFrameRect(frame, dx, dy));
        const mesh = layer.object3d;
        placePaperdollBillboard(mesh, this.camera, x, ground, y, i);
        mesh.visible = true;
        mesh.renderOrder = 2 + i;
        const material = mesh.material as THREE.MeshBasicMaterial;
        material.color.setHex(elapsed < flashUntilMs ? 0xffffff : 0xa8c8ff);
        material.opacity = opacity;
      }
    }

    /** 釋放角色圖層。離場後完成的外觀載入會略過更新。 */
    dispose(): void {
      if (this.disposed) return;
      this.disposed = true;
      for (const billboard of this.playerLayers.values()) billboard.dispose();
      this.playerLayers.clear();
      for (const layer of this.mirrorLayers.values()) layer.dispose();
      this.mirrorLayers.clear();
      this.petBillboard.dispose();
      this.shieldBubble?.dispose();
      this.falconFlights?.clear();
    }
  }

  return { battlePlayerDirection, battlePlayerAction, loadBattlePaperdollAppearance, BattlePlayerVisuals };
}
