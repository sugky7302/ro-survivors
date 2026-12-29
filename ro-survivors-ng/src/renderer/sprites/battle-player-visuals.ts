import { AssassinPaperdolls } from './assassin-paperdolls';
import type { AssassinFx } from '../effects/skills/assassin-fx-art';
import { hasPsiMantle, PsiMantleTrail } from './psi-mantle-trail';
import { spriteFrame } from './sprite-frame';
import { composePaperdollLayers } from './paperdoll-layers';
import {
  PAPERDOLL_CAST_CYCLE_MS, PAPERDOLL_WALK_CYCLE_MS, PaperdollAnimationClock, hasPaperdollCombatMotion,
  meleePaperdollFrame, paperdollAnimationFrame, paperdollDirection, type MeleeContactPose,
} from './paperdoll-animation';
import * as THREE from 'three';
import { hasPlayerImpact, playerImpactPose } from '../effects/hit-feedback/player-hit-feedback';
import type { BattleEvent, BattlePlayerState, BattleState, CharacterLook } from '@game/presentation';
import { SpriteBillboard, placeUprightBillboard } from './sprite-billboard';
import { PaperdollWeaponTip } from './paperdoll-weapon-tip';
import { paperdollFrameRect, placePaperdollBillboard, PlayerPaperdollTextures } from './paperdoll-billboard';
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
    pose?: { readonly body: SpriteAsset; readonly direction: number; readonly activeAction?: string; readonly ignoreCombatTimers?: boolean },
  ): string {
    if (player.dead) return 'dead';
    const combatAction = pose?.activeAction ?? (pose?.ignoreCombatTimers ? undefined : player.attackAnimMs > 0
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
  class BattlePlayerVisuals {
    private readonly weaponTip = new PaperdollWeaponTip();
    private readonly playerAnimation = new PaperdollAnimationClock();
    private falconFlights?: InstanceType<typeof BattleFalconFlights>;
    private playerPose?: { action: string; until: number };
    private previousAttackMs = 0;
    private previousCastMs = 0;
    private readonly assassinPaperdolls: AssassinPaperdolls;
    // 遮擋順序會隨方向改變。以部位保存貼圖，避免轉向時兩個圖層互相重傳圖集。
    private readonly mirrorLayers = new Map<string, SpriteBillboard>();
    private readonly playerLayers = new Map<string, SpriteBillboard>();
    private readonly playerTextures: PlayerPaperdollTextures;
    private readonly petBillboard = new SpriteBillboard(document.createElement('canvas'));
    private appearance: BattlePlayerAppearance | null = null;
    private lookKey = '';
    private bodyKey = '';
    private meleeOwnsPose = false;
    private lookRevision = 0;
    private storyHurtUntil = 0;
    private playerCloakUntilMs = 0;
    private playerImpactAtMs = Number.NEGATIVE_INFINITY;
    private disposed = false;
    private readonly pierceHeightSample = new THREE.Vector3();
    private readonly mantleLight = { value: 0 };
    private readonly mantleTrail = new PsiMantleTrail();
    private shieldRing?: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
    private shieldDome?: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;

    /** 使用場景的鏡頭與素材。角色圖層在首次繪製時建立。 */
    constructor(
      private readonly scene: THREE.Scene,
      private readonly camera: THREE.PerspectiveCamera,
      private readonly manifest: AssetManifest,
      private readonly groundHeight: (x: number, y: number) => number | undefined,
      private readonly cameraYaw: () => number,
      private readonly reducedMotion: () => boolean,
      renderer?: THREE.WebGLRenderer,
      private readonly lowFxQuality = () => false,
    ) {
      this.playerTextures = new PlayerPaperdollTextures(renderer);
      this.assassinPaperdolls = new AssassinPaperdolls(scene, camera, groundHeight, cameraYaw, this.playerTextures);
      this.petBillboard.object3d.visible = false;
      this.scene.add(this.petBillboard.object3d);
    }

    /** 接收刺客分身的呈現事件，與玩家動畫使用同一時鐘。 */
    addAssassinEcho(event: AssassinFx, now: number): void {
      this.assassinPaperdolls.add(event, now);
    }

    /** 提供技能特效需要的目前手推車素材。 */
    get cart(): SpriteAsset | undefined { return this.appearance?.equipment?.cart; }

    /** 讀取外觀載入版本。換武器或坐騎時，舊槍線須立即結束。 */
    get pierceWeaponRevision(): number { return this.lookRevision; }

    /** 從已擺位的武器精靈取得本幀槍線起點。 */
    readPierceWeaponTip(dx: number, dz: number, output: THREE.Vector3): boolean {
      return this.weaponTip.read(this.camera, dx, dz, this.groundHeight, output);
    }

    /** 量測身體和頭部在畫面中的高度，讓騎乘、步行及不同畫布比例使用同一尺標。 */
    readPierceHeight(): number {
      let top = -Infinity;
      let bottom = Infinity;
      for (const role of ['body', 'head']) {
        const mesh = this.playerLayers.get(role)?.object3d;
        if (!mesh?.visible) continue;
        const vertices = mesh.geometry.getAttribute('position');
        for (let index = 0; index < vertices.count; index++) {
          this.pierceHeightSample.fromBufferAttribute(vertices, index);
          const { y } = mesh.localToWorld(this.pierceHeightSample).project(this.camera);
          top = Math.max(top, y);
          bottom = Math.min(bottom, y);
        }
      }
      return Math.max(0, top - bottom);
    }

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
      if (rewound) this.mantleTrail.clear();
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
          this.assassinPaperdolls.dispose();
          this.releasePlayerLayers();
          this.appearance = loaded;
          this.bodyKey = parts.bodyKey;
          // 殘影借用舊貼圖。切換前須卸下殘影，讓本體在同一幀釋放原貼圖。
          this.playerTextures.setAppearance(loaded, () => {
            this.mantleTrail.dispose();
            this.releaseMirrorLayers();
          });
        }
      } catch {
        if (revision === this.lookRevision) this.lookKey = '';
      }
    }

    /** 繪製角色與依模擬位置活動的寵物。 */
    render(
      state: BattleState, ground: number, now: number, events: readonly BattleEvent[] = [], cinematic = false,
      melee?: MeleeContactPose,
    ): void {
      const appearance = this.appearance;
      this.weaponTip.setFrame();
      if (!appearance) return;
      const player = state.player;
      const { body, head, equipment, pet, falcon } = appearance;
      const yaw = this.cameraYaw();
      const direction = melee
        ? paperdollDirection(melee.dirX, melee.dirY, yaw) : battlePlayerDirection(player, yaw);
      const castStarted = player.castAnimMs > this.previousCastMs;
      const attackStarted = player.attackAnimMs > this.previousAttackMs;
      this.previousCastMs = player.castAnimMs;
      this.previousAttackMs = player.attackAnimMs;
      if (melee) {
        this.meleeOwnsPose = true;
        this.playerPose = undefined;
      } else if (castStarted || attackStarted) {
        this.meleeOwnsPose = false;
        this.playerPose = {
          action: castStarted ? 'cast' : selectEquipmentAttackAction(equipment),
          until: now + PAPERDOLL_CAST_CYCLE_MS,
        };
      }
      const activePose = !player.dead && this.playerPose && now < this.playerPose.until ? this.playerPose : undefined;
      const action = now < this.storyHurtUntil ? 'hurt' : battlePlayerAction(player, equipment, {
        body, direction, activeAction: melee ? selectEquipmentAttackAction(equipment) : activePose?.action,
        ignoreCombatTimers: this.meleeOwnsPose,
      });
      const oneShot = activePose?.action === action;
      const elapsed = this.playerAnimation.elapsed(action, now, oneShot && (castStarted || attackStarted));
      const duration = oneShot ? PAPERDOLL_CAST_CYCLE_MS : action === 'walk' ? PAPERDOLL_WALK_CYCLE_MS : undefined;
      const tick = melee && (action === 'attack' || action === 'attack2' || action === 'attack3')
        ? meleePaperdollFrame(body.data, action, direction, this.bodyKey, melee)
        : paperdollAnimationFrame(body.data, action, direction, elapsed, duration, !oneShot && !player.dead);
      const reducedMotion = this.reducedMotion();
      const perched = !player.dead && !cinematic ? falcon : undefined;
      let layers = composePaperdollLayers(body, head, equipment, action, direction, tick,
        perched ? { asset: perched, elapsedMs: reducedMotion ? 0 : now } : undefined);
      if (perched && !reducedMotion) {
        this.falconFlights ??= new BattleFalconFlights(this.scene, (x, y) => this.groundHeight(x, y) ?? 0);
        const shoulder = layers.find((layer) => layer.role === 'falcon');
        if (this.falconFlights.render(state, perched, events, shoulder, this.camera, this.cameraYaw(), this.playerTextures)) {
          layers = layers.filter((layer) => layer.role !== 'falcon');
        }
      } else {
        this.falconFlights?.clear();
      }
      const pose = playerImpactPose(
        now - this.playerImpactAtMs,
        player.dead || (this.reducedMotion()),
      );

      const mantle = hasPsiMantle(player);
      this.mantleLight.value = mantle && pose.tint === 0xffffff ? 1 : 0;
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
          if (role !== 'falcon' && role !== 'cart') {
            // 乘色無法染亮深色衣料。在圖集取樣後補少量藍光，保留透明邊緣與原圖明暗。
            const material = billboard.object3d.material as THREE.MeshBasicMaterial;
            material.onBeforeCompile = shader => {
              shader.uniforms['mantleLight'] = this.mantleLight;
              shader.fragmentShader = 'uniform float mantleLight;\n' + shader.fragmentShader.replace(
                '#include <color_fragment>',
                '#include <color_fragment>\ndiffuseColor.rgb += mantleLight * vec3(0.018, 0.031, 0.105);',
              );
            };
          }
        }
        billboard.object3d.renderOrder = 3 + i;
        billboard.object3d.name = role;
        this.playerTextures.draw(billboard, asset, paperdollFrameRect(frameData, dx, dy));
        placePaperdollBillboard(billboard.object3d, this.camera, player.x, ground, player.y, i);
        billboard.object3d.scale.x *= pose.scaleX;
        billboard.object3d.scale.y *= pose.scaleY;
        billboard.object3d.rotateZ(pose.roll);
        billboard.object3d.visible = true;
        if (role === 'weapon') this.weaponTip.setFrame(asset, frameData, billboard.object3d);
        const material = billboard.object3d.material as THREE.MeshBasicMaterial;
        const coated = mantle && role !== 'falcon' && role !== 'cart';
        material.color.setHex(coated && pose.tint === 0xffffff ? 0xa9bcff : pose.tint);
        material.opacity = opacity;
      }

      if (mantle && !reducedMotion && !cinematic) {
        this.mantleTrail.render(this.scene, this.camera, player, ground, state.wave?.elapsedMs ?? now,
          layers, this.playerLayers, opacity);
      } else {
        this.mantleTrail.clear();
      }
      this.renderShield(player, ground, mantle);
      this.renderMirror(state, now, cinematic);
      this.assassinPaperdolls.update(this.appearance, now, this.reducedMotion(), cinematic || player.dead, this.lowFxQuality());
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

    /** 只有一般護盾顯示腳環與球罩。 */
    private renderShield(player: BattlePlayerState, ground: number, mantle: boolean): void {
      const active = !mantle && player.shield > (player.ironwallShield ?? 0) && !player.dead;
      if (!active) {
        if (this.shieldRing) this.shieldRing.visible = false;
        if (this.shieldDome) this.shieldDome.visible = false;
        return;
      }
      if (!this.shieldRing) {
        const material = new THREE.ShaderMaterial({
          uniforms: { opacity: { value: 0 } },
          vertexShader: `varying vec2 ringUv;
            void main() { ringUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: `uniform float opacity; varying vec2 ringUv;
            void main() {
              float d = length(ringUv - 0.5) * 2.0;
              float ring = smoothstep(0.62, 0.86, d) * (1.0 - smoothstep(0.9, 1.0, d));
              float fill = (1.0 - smoothstep(0.0, 0.9, d)) * 0.25;
              gl_FragColor = vec4(vec3(0.88, 0.88, 0.9), (ring + fill) * opacity);
            }`,
          transparent: true, depthWrite: false, blending: THREE.NormalBlending,
          polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide,
        });
        this.shieldRing = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
        this.shieldRing.rotation.x = -Math.PI / 2;
        this.shieldRing.renderOrder = 1;
        this.shieldRing.scale.set(64, 64, 1);
        this.scene.add(this.shieldRing);
      }
      if (!this.shieldDome) {
        const material = new THREE.MeshBasicMaterial({
          color: 0xdcdcdc, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.NormalBlending,
        });
        this.shieldDome = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), material);
        this.shieldDome.renderOrder = 20;
        this.scene.add(this.shieldDome);
      }
      this.shieldRing.visible = true;
      this.shieldRing.position.set(player.x, ground + 1, player.y);
      // 灰白色、固定 50% 透明（Arvin 2026-12-16）。
      this.shieldRing.material.uniforms['opacity'].value = 0.5;
      // 球罩依目前角色圖層的實際高度放大並置中，頭部與武器都要包在裡面。
      let height = 0;
      for (const billboard of this.playerLayers.values()) {
        if (billboard.object3d.visible) height = Math.max(height, billboard.object3d.scale.y);
      }
      height = Math.max(96, height);
      this.shieldDome.visible = true;
      this.shieldDome.scale.set(Math.max(34, height * 0.4), height * 0.6, Math.max(34, height * 0.4));
      this.shieldDome.position.set(player.x, ground + height * 0.5, player.y);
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
        this.playerTextures.draw(layer, asset, paperdollFrameRect(frame, dx, dy));
        const mesh = layer.object3d;
        placePaperdollBillboard(mesh, this.camera, x, ground, y, i);
        mesh.visible = true;
        mesh.renderOrder = 2 + i;
        const material = mesh.material as THREE.MeshBasicMaterial;
        material.color.setHex(elapsed < flashUntilMs ? 0xffffff : 0xa8c8ff);
        material.opacity = opacity;
      }
    }

    /** 先清除貼圖借用者，再釋放目前外觀的 GPU 貼圖和本機圖集。 */
    private releasePlayerLayers(): void {
      this.mantleTrail.dispose();
      for (const billboard of this.playerLayers.values()) billboard.dispose();
      this.playerLayers.clear();
      this.releaseMirrorLayers();
      this.falconFlights?.clear();
      this.playerTextures.release();
    }

    /** 釋放分身持有的舊版貼圖，下一幀會用目前外觀重建。 */
    private releaseMirrorLayers(): void {
      for (const layer of this.mirrorLayers.values()) layer.dispose();
      this.mirrorLayers.clear();
    }

    /** 釋放角色圖層。離場後完成的外觀載入會略過更新。 */
    dispose(): void {
      if (this.disposed) return;
      this.disposed = true;
      this.assassinPaperdolls.dispose();
      this.releasePlayerLayers();
      this.appearance = null;
      this.petBillboard.dispose();
      for (const mesh of [this.shieldRing, this.shieldDome]) {
        if (!mesh) continue;
        mesh.removeFromParent();
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    }
  }

  return { battlePlayerDirection, battlePlayerAction, loadBattlePaperdollAppearance, BattlePlayerVisuals };
}
