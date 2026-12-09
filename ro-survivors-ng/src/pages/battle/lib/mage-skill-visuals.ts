import * as THREE from 'three';
import {
  loadSpriteAsset, paperdollDirection, resolveManifestFxTextureUrl, resolveManifestSpritePath, sampleStrAnimation, sharedStrLoader,
  strAnimationDuration, type AssetManifest, type SpriteAsset, type StrAnimationAsset,
} from '@shared/lib/assets';
import { createSpriteAtlasTexture, SpriteBillboard, spriteFrameRect } from '@shared/lib/world-renderer';
import { ELEMENT_BOLT_FLIGHT_MS, LIGHTNING_STR_START_MS, SOUL_STRIKE_FLIGHT_MS } from '../model/battle-skill-audio';
import type { BattleEvent, BattleMonsterState, BattleProjectileState, BattleZoneState, MonsterGroundSprite } from '../model/battle-state';
import { COMBAT_ATLAS, COMBAT_CAST_SPARKS, COMBAT_PARTICLES, COMBAT_STR, COMBAT_WAVES } from './combat-skill-art';

/** 戰鬥平面上的位置，與地形高度分開處理。 */
type Point = { readonly x: number; readonly y: number };
/** 戰鬥模擬器交給場景的單次特效事件。 */
type VisualEvent = Extract<BattleEvent, { type: 'fx' }>;
/** 場景依目前動畫年齡推進並回收的特效。 */
type Visual = { age: number; duration: number; frame: (age: number, opacity: number) => void; dispose: () => void };

/** 控制 STR 的起始影格及怪物落點配對圖層。 */
interface StrVisualOptions {
  readonly startMs?: number;
  readonly monsterGround?: true;
}

/** 視覺物件以模擬 ID 保存，並於同一 ID 結束時釋放。 */
type CombatFieldVisual<T> = { readonly frame: (state: T, opacity: number) => void; readonly dispose: () => void };

const BOLT_DURATION = ELEMENT_BOLT_FLIGHT_MS;
const SIGHT_BILLBOARD_HEIGHT = 25;
const SIGHT_BILLBOARD_SCALE = 1.8;
const BOLT_OFFSET = 2.2 * 32;
const BOLT_FALL_HEIGHT = 640;
const SOUL_TRAIL_DELAY = 20;
const SOUL_TRAIL_COUNT = 5;
const LENS_SECTORS = [17, 67, 117, 167, 217, 272, 317, 350] as const;
// 原作 Ft 與 Ba.LENS 使用同一組光紋。
const LENS_SKILLS = new Set([
  'bash', 'arrow_shower', 'holy_smite', 'napalm', 'holy_light', 'atk_bow', 'double_strafe', 'arrow_repel', 'throw_stone', 'shuriken', 'kunai', 'huuma',
  'atk_shuriken', 'spear_boomerang', 'beast_strafing', 'phantasmic_arrow', 'arrow_vulcan', 'finger_offensive', 'axe_boomerang',
  'atk_sword', 'atk_twohand', 'atk_axe', 'atk_axe2', 'atk_spear', 'atk_lance', 'atk_dagger', 'atk_blunt',
  'atk_katar', 'atk_book', 'atk_whip', 'sword_dance', 'arcane_shot', 'pierce', 'auto_counter', 'holy_cross',
  'grand_cross', 'earth_spike', 'heavens_drive', 'magnus_exorcismus', 'brandish_spear', 'combo_finish',
  'asura_strike', 'sonic_blow', 'grimtooth', 'raid', 'intimidate', 'axe_tornado', 'rush_quake',
  'ore_discovery', 'falling_star', 'esma', 'estun', 'tornado_kick', 'heel_drop', 'roundhouse',
  'atk_fist', 'atk_knuckle', 'cart_rush', 'charge_attack', 'bowling_bash', 'blitz_beat',
  'chain_combo', 'back_stab', 'new_moon_kick',
]);
/** 提前解碼兩種雷術及命中貼圖，讓第一次施放也能從指定影格開始。 */
const TIMED_STR_IDS = ['str_lightning', 'str_thunderstorm', 'str_windhit1', 'str_windhit2', 'str_windhit3', 'str_freeze'];
const ICE_OVERLAY = 'fx_freeze';
const ICE_RISE_MS = 110;
const ICE_STAY_MS = 520;
const ICE_SINK_MS = 260;
// 原作先繪製角色，再疊上落地精靈。順序須高於角色的各紙娃娃圖層。
const MONSTER_GROUND_RENDER_ORDER = 20;
const MONSTER_GROUND_PRELOAD = ['fx_hydra_atk', 'fx_mandragora_atk', 'fx_firepillar'];
const FIRE_BOLT_FRAMES = Array.from({ length: 6 }, (_, i) => `tex_firebolt${i + 1}`);

/** soul_linker Hu。落下弧線用二次時間，貼圖每 30 ms 換格。 */
export function mageBoltPose(age: number, textureCount: number, direction: number, duration = BOLT_DURATION) {
  const progress = THREE.MathUtils.clamp(age / duration, 0, 1);
  const remaining = 1 - progress * progress;
  return {
    frame: Math.floor(age / 30) % textureCount,
    offset: direction * BOLT_OFFSET * remaining,
    height: BOLT_FALL_HEIGHT * remaining + 30,
    rotation: -Math.atan2(BOLT_FALL_HEIGHT, -BOLT_OFFSET * direction),
    opacity: progress <= 0.92 ? 1 : (1 - progress) / 0.08,
  };
}

/** 依原作 x8 的半格 32 單位計算彎道。每粒尾跡沿同一條曲線延後出發。 */
export function mageSoulPose(source: Point, target: Point, index: number, progress: number) {
  const dx = target.x - source.x;
  const dy = target.y - source.y;
  const length = Math.hypot(dx, dy) || 1;
  const angle = index % 5 * 2 * Math.PI / 5;
  const arc = Math.sin(Math.PI * progress);
  const retreat = 3 * 32 * arc;
  const lateral = 4 * 32 * (1 + index % 5 * 0.1) * arc;
  return {
    x: source.x + dx * progress - (dx * retreat + dy * lateral * Math.cos(angle)) / length,
    y: source.y + dy * progress - (dy * retreat - dx * lateral * Math.cos(angle)) / length,
    height: 45 - 15 * progress + Math.max(-30, lateral * Math.sin(angle) * 0.8),
  };
}

/** 管理技能與怪物落地攻擊的短時特效，以及技能持續區域。 */
export class MageSkillVisuals {
  private readonly effects: Visual[] = [];
  private readonly sightOrbs = new Map<number, SpriteBillboard>();
  private readonly skillProjectiles = new Map<number, CombatFieldVisual<BattleProjectileState>>();
  private readonly skillZones = new Map<number, CombatFieldVisual<BattleZoneState>>();
  private playerPoint: Point = { x: 0, y: 0 };
  private readonly frozenMonsters = new Map<number, SpriteBillboard>();
  private defaultCart?: SpriteAsset;
  private sightAssetLoad?: Promise<void>;
  private sightArt?: { readonly asset: SpriteAsset; readonly texture: THREE.Texture };
  private readonly walls = new Map<number, Visual>();
  private readonly pendingWalls = new Set<number>();
  private activeWallIds = new Set<number>();
  private readonly wallPositions = new Map<number, Point>();
  private readonly textures = new Map<string | HTMLImageElement | HTMLCanvasElement, THREE.Texture>();
  private readonly groundAtlases = new Map<string, SpriteAsset>();
  private readonly groundTextures = new Map<SpriteAsset, THREE.Texture>();
  private readonly str = new Map<string, Promise<StrAnimationAsset>>();
  /** 播放已解碼的 STR 時立即建立圖層。 */
  private readonly readyStr = new Map<string, StrAnimationAsset>();
  private readonly loader = new THREE.TextureLoader();
  private readonly cameraBack = new THREE.Vector3();
  private readonly boltRight = new THREE.Vector3();
  private readonly boltUp = new THREE.Vector3();
  private readonly soulTextureReady: Promise<THREE.Texture | undefined>;
  private soulTexture?: THREE.Texture;
  private visualElapsedMs = 0;
  private soulIndex = 0;
  private boltIndex = 0;
  private windIndex = 0;
  /** 依落點順序輪替原有的隕石動畫。 */
  private meteorIndex = 0;
  private impactIndex = 0;
  private fireHitIndex = 0;
  private readonly cameraRight = new THREE.Vector3();
  private readonly cameraUp = new THREE.Vector3();
  private disposed = false;

  /** 使用場景相機和地形高度對齊特效。 */
  constructor(
    private readonly group: THREE.Group,
    private readonly manifest: AssetManifest,
    private readonly ground: (x: number, y: number) => number,
    private readonly camera: THREE.Camera,
  ) {
    for (const id of TIMED_STR_IDS) {
      if (this.manifest.str?.[id]) void this.loadStr(id).catch(() => undefined);
    }
    for (const id of [...MONSTER_GROUND_PRELOAD, ICE_OVERLAY, 'fx_arrow', 'fx_coin']) {
      void this.loadGroundAtlas(id).catch(() => undefined);
    }
    this.soulTextureReady = this.loadSoulTexture().catch(() => undefined);
    const cartPath = this.manifest.carts?.[0];
    if (cartPath) void loadSpriteAsset(cartPath).then((asset) => {
      if (!this.disposed) this.defaultCart = asset;
    }).catch(() => undefined);
  }

  /** 將一次戰鬥事件轉成獨立播放的畫面。 */
  add(event: VisualEvent, player: Point, cart?: SpriteAsset): void {
    this.playerPoint = player;
    if (event.groundSprite) {
      const options = event.groundSprite;
      const ready = this.groundAtlases.get(event.fx);
      if (ready) this.addGroundImpact(event, ready, options);
      else void this.loadGroundAtlas(event.fx).then((asset) => {
        if (asset && !this.disposed) this.addGroundImpact(event, asset, options);
      }).catch(() => undefined);
      if (options.str) this.addStr(options.str.id, event, options.str.scale, { monsterGround: true });
      return;
    }
    switch (event.fx) {
      case 'fx_firebolt': this.addBolt(event, FIRE_BOLT_FRAMES); break;
      case 'fx_coldbolt': this.addBolt(event, ['tex_icearrow']); break;
      case 'fx_frost_diver_trail': this.addFrostDiverTrail(event); break;
      case 'fx_frost_diver': this.addStr('str_freeze', event, 0.9); break;
      case 'fx_falling_star_cast':
        this.addBolt(event, ['tex_pok3'], event.durationMs ?? 400, 0.9);
        break;
      case 'fx_esma_cast':
        this.addLens(event);
        break;
      case 'fx_hindsight_fire':
        this.addBolt(event, FIRE_BOLT_FRAMES, event.durationMs ?? 400, 0.5);
        break;
      case 'fx_hindsight_water':
        this.addBolt(event, ['tex_icearrow'], event.durationMs ?? 400, 0.5);
        break;
      case 'fx_hindsight_wind':
        this.addStr('str_lightning', event, 0.55);
        break;
      case 'fx_double_strafe_left':
      case 'fx_double_strafe_right':
      case 'fx_arrow_rain_circle':
      case 'fx_arrow_rain':
      case 'fx_arcane_shot_cast':
      case 'fx_fire_arrow_cast':
        this.addSkillArrow(event);
        break;
      case 'fx_zeny_rain_cast':
      case 'fx_zeny_advance':
        this.addCoinRain(event);
        break;
      case 'fx_cart_revolution_cast':
      case 'fx_cart_rush_travel':
        this.addThrownCart(event, cart ?? this.defaultCart);
        break;
      case 'fx_shield_bash_form':
        this.addShieldForm(event);
        break;
      case 'fx_sword_dance_cast':
        this.addSwordDance(event);
        break;
      case 'fx_heal_column':
        this.addCombatColumns(event, [
          [30, 30, 252, 'tex_ring_white', 0xc7ffc7],
          [32, 32, 252, 'tex_ring_white', 0xb8ffb8],
        ], true);
        break;
      case 'fx_magnum_cast':
        this.addCombatWave(event, player, 0xffa440, 270, 'tex_ring_yellow');
        break;
      case 'fx_magnum':
        this.addCombatColumns(event, [
          [event.radius * 0.65, event.radius, 28, 'tex_ring_yellow', 0xffca62],
          [event.radius * 0.72, event.radius * 0.2, 120, 'tex_bigbang', 0xff9d44],
        ]);
        break;
      case 'fx_arrow_repel_hit':
        this.addArrowRepelWake(event);
        break;
      case 'fx_poison_bomb_cast': this.addCombatFlight(event, 'tex_poisonbottle'); break;
      case 'fx_ground_drift_cast': this.addCombatFlight(event, undefined, 'fx_grounddrift'); break;
      case 'fx_tornado_kick':
        this.addCombatWave(event, player, 0xe0f1ff, undefined, 'tex_stormkick');
        break;
      case 'fx_divest_weapon':
        this.addDivestWeapon(event);
        break;
      case 'fx_lightning_cloud':
        this.addStr('str_lightning', event, 0.75, { startMs: LIGHTNING_STR_START_MS });
        break;
      case 'fx_lightning':
        this.addStr(`str_windhit${this.windIndex++ % 3 + 1}`, event, 0.55);
        break;
      case 'fx_napalm': this.addNapalm(event); break;
      case 'fx_soul_strike':
        this.fileTexture('tex_lens1');
        this.fileTexture('tex_lens2');
        this.addSoul({ x: player.x, y: player.y }, event, this.soulIndex++);
        break;
      case 'fx_soul_strike_hit': this.addLens(event); break;
      case 'fx_thunderstorm': this.addStr('str_thunderstorm', event, 0.84); break;
      case 'fx_meteor_storm': this.addStr(`str_meteor${this.meteorIndex++ % 4 + 1}`, event, event.radius / 70); break;
      case 'fx_sightrasher': this.addFireHit(event, 0.6 * event.radius / 48); break;
      default: this.addCombatArt(event, player);
    }
  }

  /** 依原作的圖集、STR 及粒子類型分派實際收到的技能特效。 */
  private addCombatArt(event: VisualEvent, player: Point): void {
    for (const [id, scale, referenceRadius] of COMBAT_STR[event.fx] ?? []) {
      this.addStr(id, event, referenceRadius ? scale * event.radius / referenceRadius : scale);
    }
    if (COMBAT_CAST_SPARKS.has(event.fx)) {
      this.addCombatParticles(event, 'tex_alpha_center', 0xffffff, 18, 600);
    }
    const atlas = COMBAT_ATLAS[event.fx];
    if (atlas) this.addCombatAtlas(atlas[0], event, atlas[1], atlas[2]);
    const particles = COMBAT_PARTICLES[event.fx];
    if (particles) this.addCombatParticles(event, ...particles);
    const wave = COMBAT_WAVES[event.fx];
    if (wave) this.addCombatWave(event, player, ...wave);
  }

  /** 播放與命中位置綁定的原作短時圖集。 */
  private addCombatAtlas(id: string, point: Point, scale: number, lift = 0): void {
    const ready = this.groundAtlases.get(id);
    const options = { scale, playbackRate: 1 };
    if (ready) this.addGroundImpact(point, ready, options, lift);
    else void this.loadGroundAtlas(id).then((asset) => {
      if (asset && !this.disposed) this.addGroundImpact(point, asset, options, lift);
    }).catch(() => undefined);
  }

  /** 以箭圖集顯示施放方向。箭雨的上升箭與落點箭使用各自的路徑。 */
  private addSkillArrow(event: VisualEvent): void {
    const asset = this.groundAtlases.get('fx_arrow');
    if (!asset) return;
    const rising = event.fx === 'fx_arrow_rain_circle';
    const falling = event.fx === 'fx_arrow_rain';
    const fire = event.fx === 'fx_fire_arrow_cast';
    const bend = event.fx === 'fx_double_strafe_right' ? 1
      : event.fx === 'fx_double_strafe_left' ? -1 : 0;
    const targetX = event.targetX ?? event.x;
    const targetY = event.targetY ?? event.y;
    const source = rising ? { x: targetX, y: targetY } : event;
    const destination = rising ? event : { x: targetX, y: targetY };
    const assetFrame = asset.data.frames[falling ? 0 : rising ? 4 : 2];
    if (!assetFrame) return;
    const duration = rising ? 230 : falling ? 150 : event.durationMs ?? 180;
    const arrowCount = rising ? 5 : 1;
    const fromHeight = falling ? 240 : 38;
    const toHeight = rising ? 440 : bend ? 26 : 14;
    const dx = destination.x - source.x;
    const dy = destination.y - source.y;
    const distance = Math.hypot(dx, dy) || 1;
    const curve = bend * Math.min(85, 20 + distance * 0.18);
    const direction = new THREE.Vector3(destination.x - source.x, -20, destination.y - source.y);
    const viewDirection = new THREE.Vector3();
    const cameraInverse = new THREE.Quaternion();
    for (let i = 0; i < arrowCount; i++) {
      const delay = i * 45;
      const arrow = new SpriteBillboard(asset.image);
      arrow.setTexture(asset.image, this.groundTexture(asset));
      arrow.setFrame(spriteFrameRect(assetFrame));
      const mesh = arrow.object3d;
      const material = mesh.material as THREE.MeshBasicMaterial;
      if (fire) material.color.setHex(0xffa64d);
      else if (event.fx === 'fx_arcane_shot_cast') material.color.setHex(0xb28bff);
      mesh.name = 'skill-arrow-flight';
      mesh.visible = false;
      this.group.add(mesh);
      this.effects.push({
        age: 0, duration: duration + delay,
        frame: (age, opacity) => {
          const progress = Math.max(0, (age - delay) / duration);
          const bow = 2 * progress * (1 - progress) * curve;
          const x = THREE.MathUtils.lerp(source.x, destination.x, progress) - dy / distance * bow;
          const y = THREE.MathUtils.lerp(source.y, destination.y, progress) + dx / distance * bow
            + (i - (arrowCount - 1) / 2) * 17 * progress;
          const lift = (fire ? 150 : bend ? 14 : 0) * Math.sin(Math.PI * progress);
          mesh.position.set(x, this.ground(x, y) + THREE.MathUtils.lerp(fromHeight, toHeight, progress) + lift, y);
          arrow.faceCamera(this.camera);
          if (!rising && !falling) {
            cameraInverse.copy(this.camera.quaternion).invert();
            const tangent = 2 * (1 - 2 * progress) * curve;
            viewDirection.set(direction.x - dy / distance * tangent, direction.y, direction.z + dx / distance * tangent)
              .applyQuaternion(cameraInverse);
            mesh.rotateZ(Math.atan2(viewDirection.y + (fire ? 100 * Math.cos(Math.PI * progress) : 0), viewDirection.x));
          }
          mesh.scale.setScalar(0.7);
          mesh.visible = age >= delay;
          material.opacity = opacity;
        },
        dispose: () => {
          mesh.removeFromParent();
          arrow.dispose();
        },
      });
    }
  }

  /** 拋出玩家的手推車部件。沒有裝備部件時使用原作預設手推車。 */
  private addThrownCart(event: VisualEvent, asset?: SpriteAsset): void {
    if (!asset || event.targetX === undefined || event.targetY === undefined) return;
    const { targetX, targetY } = event;
    const dir = paperdollDirection(targetX - event.x, targetY - event.y, this.camera.rotation.y);
    const entry = asset.data.actions['walk']?.dirs[dir]?.[0];
    const frame = asset.data.frames[typeof entry === 'number' ? entry : entry?.[0] ?? -1];
    if (!frame) return;
    const cart = new SpriteBillboard(asset.image);
    cart.setTexture(asset.image, this.groundTexture(asset));
    cart.setFrame(spriteFrameRect(frame));
    const mesh = cart.object3d;
    const material = mesh.material as THREE.MeshBasicMaterial;
    mesh.name = 'cart-revolution-flight';
    mesh.visible = false;
    this.group.add(mesh);
    const duration = event.durationMs ?? 400;
    this.effects.push({
      age: 0, duration,
      frame: (age, opacity) => {
        const progress = age / duration;
        const x = THREE.MathUtils.lerp(event.x, targetX, progress);
        const y = THREE.MathUtils.lerp(event.y, targetY, progress);
        const arc = event.fx === 'fx_cart_rush_travel' ? 8 : 90;
        mesh.position.set(x, this.ground(x, y) + arc * Math.sin(Math.PI * progress) * (1 - 0.25 * progress), y);
        cart.faceCamera(this.camera);
        mesh.rotateZ(arc / 225 * Math.sin(Math.PI * progress));
        mesh.visible = true;
        material.opacity = opacity;
      },
      dispose: () => {
        mesh.removeFromParent();
        cart.dispose();
      },
    });
  }

  /** 以五把原作 VG 的鍔、劍身和劍柄形狀繞著施放者播放。 */
  private addSwordDance(event: VisualEvent): void {
    const blade = new THREE.ConeGeometry(7, 65, 4);
    const grip = new THREE.BoxGeometry(24, 5, 8);
    const sharp = new THREE.MeshBasicMaterial({ color: 0xc5b3ff, transparent: true, depthWrite: false });
    const guard = new THREE.MeshBasicMaterial({ color: 0xffe7a0, transparent: true, depthWrite: false });
    const swords = Array.from({ length: 5 }, () => {
      const sword = new THREE.Group();
      sword.name = 'sword-dance-blade';
      const edge = new THREE.Mesh(blade, sharp);
      edge.position.y = 20;
      const hilt = new THREE.Mesh(grip, guard);
      hilt.position.y = -12;
      sword.add(edge, hilt);
      this.group.add(sword);
      return sword;
    });
    const duration = event.durationMs ?? 1300;
    this.effects.push({
      age: 0, duration,
      frame: (age, opacity) => {
        const player = this.playerPoint;
        sharp.opacity = guard.opacity = opacity * Math.min(1, (duration - age) / 210);
        for (const [index, sword] of swords.entries()) {
          const spin = index * Math.PI * 2 / swords.length + age * 0.0094;
          const entry = THREE.MathUtils.clamp((age - index * 35) / 170, 0, 1);
          const orbit = event.radius * 0.55 * (0.35 + entry * 0.65);
          const x = player.x + Math.cos(spin) * orbit;
          const y = player.y + Math.sin(spin) * orbit;
          sword.position.set(x, this.ground(x, y) + 42 + 66 * (1 - entry), y);
          sword.rotation.set(0.78, -spin, 0.28);
          sword.scale.setScalar(entry);
        }
      },
      dispose: () => {
        for (const sword of swords) sword.removeFromParent();
        blade.dispose();
        grip.dispose();
        sharp.dispose();
        guard.dispose();
      },
    });
  }

  /** 依各層的原作貼圖與尺寸建立環柱。治療柱跟隨施放者。 */
  private addCombatColumns(
    event: VisualEvent,
    layers: readonly (readonly [number, number, number, string, number])[],
    followsPlayer = false,
  ): void {
    const duration = event.fx === 'fx_magnum' ? 300 : event.durationMs ?? 600;
    for (const [bottom, top, height, texture, color] of layers) {
      const geometry = new THREE.CylinderGeometry(top, bottom, height, 32, 1, true);
      const material = new THREE.MeshBasicMaterial({
        map: this.fileTexture(texture), color, transparent: true, depthWrite: false,
        side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = event.fx === 'fx_magnum' ? 'magnum-blast-layer' : 'heal-column';
      this.group.add(mesh);
      this.effects.push({
        age: 0, duration,
        frame: (age, opacity) => {
          const { x, y } = followsPlayer ? this.playerPoint : event;
          const progress = age / duration;
          mesh.position.set(x, this.ground(x, y) + height / 2, y);
          mesh.rotation.y = age * 0.008;
          mesh.scale.set(0.45 + progress * 0.65, 1, 0.45 + progress * 0.65);
          material.opacity = opacity * Math.min(1, age / 40) * (1 - progress) * 0.7;
        },
        dispose: () => {
          mesh.removeFromParent();
          geometry.dispose();
          material.dispose();
        },
      });
    }
  }

  /** 將玩家每次渲染的位置提供給隨身演出，不重新建立特效。 */
  updatePlayerPoint(player: Point): void {
    this.playerPoint = player;
  }

  /** 衝鋒箭命中後沿飛行方向留下短促的青白流光。 */
  private addArrowRepelWake(event: VisualEvent): void {
    const { targetX, targetY } = event;
    if (targetX === undefined || targetY === undefined) return;
    const dx = targetX - event.x;
    const dy = targetY - event.y;
    const texture = this.fileTexture('tex_pok3');
    if (!texture) return;
    const sparks = Array.from({ length: 10 }, () => this.sprite(THREE.AdditiveBlending));
    const duration = event.durationMs ?? 220;
    this.effects.push({
      age: 0, duration,
      frame: (age, opacity) => {
        const progress = age / duration;
        for (const [index, spark] of sparks.entries()) {
          const offset = (index - 4.5) * 0.08;
          this.place(spark, event.x + (dx - dy * offset) * progress, event.y + (dy + dx * offset) * progress,
            26 + index * 1.8 + 24 * Math.sin(progress * Math.PI));
          spark.scale.setScalar(7 + 9 * (1 - progress));
          spark.material.map = texture;
          spark.material.color.setHex(0xa8d7ff);
          spark.material.opacity = opacity * (1 - progress) * 0.8;
          spark.visible = Boolean(texture.image);
        }
      },
      dispose: () => this.removeSprites(sparks),
    });
  }

  /** 在落點區域持續落下原作硬幣，直到最後一波結束。 */
  private addCoinRain(event: VisualEvent): void {
    const asset = this.groundAtlases.get('fx_coin');
    const action = asset?.data.actions['a0'];
    const frames = action?.dirs[0];
    if (!asset || !action || !frames?.length) return;
    const duration = event.durationMs ?? 1950;
    const coins = Array.from({ length: 12 }, (_, index) => {
      const coin = new SpriteBillboard(asset.image);
      coin.setTexture(asset.image, this.groundTexture(asset));
      const mesh = coin.object3d;
      mesh.name = 'zeny-rain-coin';
      mesh.visible = false;
      this.group.add(mesh);
      const distance = event.radius * Math.sqrt((index + 0.5) / 12);
      const angle = index * 2.399963;
      return { coin, mesh, x: event.x + distance * Math.cos(angle), y: event.y + distance * Math.sin(angle) };
    });
    this.effects.push({
      age: 0, duration,
      frame: (age, opacity) => {
        for (const [index, { coin, mesh, x, y }] of coins.entries()) {
          const elapsed = age - index * 42;
          if (elapsed < 0) continue;
          const progress = elapsed % 510 / 510;
          const entry = frames[Math.floor(elapsed / Math.max(1, action.delay)) % frames.length];
          const frame = asset.data.frames[typeof entry === 'number' ? entry : entry?.[0] ?? -1];
          if (!frame) continue;
          coin.setFrame(spriteFrameRect(frame));
          mesh.position.set(x, this.ground(x, y) + 4 + 265 * (1 - progress), y);
          mesh.scale.setScalar(1.25);
          coin.faceCamera(this.camera);
          mesh.visible = true;
          (mesh.material as THREE.MeshBasicMaterial).opacity = opacity * Math.min(1, (duration - age) / 180);
        }
      },
      dispose: () => {
        for (const { coin, mesh } of coins) {
          mesh.removeFromParent();
          coin.dispose();
        }
      },
    });
  }

  /** 在落地結算前顯示瓶罐或榴彈的拋物線。 */
  private addCombatFlight(event: VisualEvent, textureId?: string, spriteId?: string): void {
    if (event.targetX === undefined || event.targetY === undefined) return;
    const targetX = event.targetX;
    const targetY = event.targetY;
    const sprite = this.sprite(THREE.NormalBlending);
    sprite.material.map = textureId ? this.fileTexture(textureId) : null;
    let imageTexture: THREE.Texture | undefined;
    if (spriteId) {
      void this.loadGroundAtlas(spriteId).then((asset) => {
        if (!asset || this.disposed || sprite.parent === null) return;
        const frame = asset.data.frames[0];
        if (!frame) return;
        const [x, y, width, height] = frame;
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d');
        if (!context) return;
        context.drawImage(asset.image, x, y, width, height, 0, 0, width, height);
        imageTexture = new THREE.CanvasTexture(canvas);
        imageTexture.colorSpace = THREE.SRGBColorSpace;
        sprite.material.map = imageTexture;
      }).catch(() => undefined);
    }
    const duration = event.durationMs ?? 450;
    this.effects.push({
      age: 0,
      duration,
      frame: (age, opacity) => {
        const progress = age / duration;
        const x = THREE.MathUtils.lerp(event.x, targetX, progress);
        const y = THREE.MathUtils.lerp(event.y, targetY, progress);
        this.place(sprite, x, y, 20 + Math.sin(Math.PI * progress) * 90);
        sprite.scale.set(32, 32, 1);
        sprite.material.rotation = progress * 8;
        sprite.material.opacity = opacity;
        sprite.visible = Boolean(sprite.material.map?.image);
      },
      dispose: () => {
        imageTexture?.dispose();
        this.removeSprites([sprite]);
      },
    });
  }

  /** 以原作的粒子貼圖顯示短時散射，並按畫面設定縮放透明度。 */
  private addCombatParticles(event: VisualEvent, id: string, color: number, count: number, duration: number): void {
    const texture = this.fileTexture(id);
    if (!texture) return;
    const sprites = Array.from({ length: count }, () => {
      const sprite = this.sprite(THREE.AdditiveBlending);
      sprite.material.map = texture;
      sprite.material.color.setHex(color);
      return sprite;
    });
    this.effects.push({
      age: 0,
      duration,
      frame: (age, opacity) => {
        const progress = age / duration;
        for (const [index, sprite] of sprites.entries()) {
          const angle = index * 2.399963;
          const distance = (0.12 + (index % 4) * 0.045) * event.radius * (1 + progress * 3);
          const scale = (22 + index % 6 * 3) * (0.6 + progress * 0.9);
          this.place(sprite, event.x + Math.cos(angle) * distance, event.y + Math.sin(angle) * distance,
            18 + Math.sin(progress * Math.PI) * (28 + index % 5 * 6));
          sprite.scale.set(scale, scale, 1);
          sprite.material.opacity = opacity * (1 - progress) ** 1.5;
          sprite.visible = Boolean(texture.image);
        }
      },
      dispose: () => this.removeSprites(sprites),
    });
  }

  /** 將地面圓形或扇形波紋對準技能落點與出手方向。 */
  private addCombatWave(event: VisualEvent, player: Point, color: number, angle?: number, textureId?: string): void {
    const sweep = angle === undefined ? Math.PI * 2 : THREE.MathUtils.degToRad(angle);
    const direction = event.angle ?? (event.targetX !== undefined && event.targetY !== undefined
      ? Math.atan2(event.y - event.targetY, event.targetX - event.x)
      : Math.atan2(player.y - event.y, event.x - player.x));
    const geometry = new THREE.RingGeometry(0.78, 1, 28, 1, direction - sweep / 2, sweep);
    const material = new THREE.MeshBasicMaterial({
      color, map: textureId ? this.fileTexture(textureId) : null,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'combat-skill-wave';
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(event.x, this.ground(event.x, event.y) + 4, event.y);
    this.group.add(mesh);
    const duration = Math.max(300, event.durationMs ?? 450);
    this.effects.push({
      age: 0,
      duration,
      frame: (age, opacity) => {
        const progress = age / duration;
        mesh.scale.setScalar(Math.max(24, event.radius) * (0.3 + progress ** 0.65 * 0.76));
        material.opacity = 0.65 * opacity * (1 - progress);
      },
      dispose: () => {
        mesh.removeFromParent();
        geometry.dispose();
        material.dispose();
      },
    });
  }

  /** 卸除武器時，將原作的雙下箭頭疊到目標上方。 */
  private addDivestWeapon(point: Point): void {
    const geometry = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-9, 5, 0), new THREE.Vector3(0, -4, 0), new THREE.Vector3(9, 5, 0),
      new THREE.Vector3(-9, -7, 0), new THREE.Vector3(0, -16, 0), new THREE.Vector3(9, -7, 0),
    ]);
    geometry.setIndex([0, 1, 1, 2, 3, 4, 4, 5]);
    const material = new THREE.LineBasicMaterial({ color: 0xe6dcff, transparent: true, depthWrite: false });
    const arrows = new THREE.LineSegments(geometry, material);
    this.group.add(arrows);
    this.effects.push({
      age: 0,
      duration: 750,
      frame: (age, opacity) => {
        const progress = age / 750;
        arrows.position.set(point.x, this.ground(point.x, point.y) + 85 - 22 * progress, point.y);
        arrows.quaternion.copy(this.camera.quaternion);
        material.opacity = opacity * Math.min(progress / 0.2, (1 - progress) / 0.8);
      },
      dispose: () => {
        arrows.removeFromParent();
        geometry.dispose();
        material.dispose();
      },
    });
  }

  /** 冰晶沿施放點至目標的地面依序長出。每條路徑共用一次繪製。 */
  private addFrostDiverTrail(event: VisualEvent): void {
    if (event.targetX === undefined || event.targetY === undefined) return;
    const dx = event.targetX - event.x;
    const dy = event.targetY - event.y;
    const distance = Math.hypot(dx, dy);
    const groups = Math.max(4, Math.min(32, Math.round(distance / 15)));
    const flightMs = event.durationMs ?? 550;
    const geometry = new THREE.CylinderGeometry(0.1, 0.58, 1, 5);
    geometry.translate(0, 0.5, 0);
    const vertices = geometry.attributes['position']!;
    const colors: number[] = [];
    const base = new THREE.Color(0x4399e5);
    const tip = new THREE.Color(0xedfcff);
    for (let i = 0; i < vertices.count; i++) {
      const color = base.clone().lerp(tip, vertices.getY(i));
      colors.push(color.r, color.g, color.b);
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

    const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false });
    const mesh = new THREE.InstancedMesh(geometry, material, groups * 2);
    mesh.name = 'frost-diver-crystals';
    mesh.renderOrder = 6;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.visible = false;
    this.group.add(mesh);
    const form = new THREE.Object3D();
    const crystals = Array.from({ length: mesh.count }, (_, index) => {
      const progress = (Math.floor(index / 2) + 1) / groups;
      const offset = (index % 2 === 0 ? -1 : 1) * (2 + index % 7);
      const x = event.x + dx * progress - dy / Math.max(1, distance) * offset;
      const y = event.y + dy * progress + dx / Math.max(1, distance) * offset;
      return { x, y, height: this.ground(x, y), born: progress * flightMs,
        length: (26 + index % 8 * 2) * (0.75 + progress * 0.5) * (index % 2 === 0 ? 1 : 0.68) };
    });
    this.effects.push({
      age: 0,
      duration: flightMs + ICE_STAY_MS + ICE_SINK_MS,
      frame: (age, opacity) => {
        for (const [index, crystal] of crystals.entries()) {
          const elapsed = age - crystal.born;
          const rise = Math.max(0, Math.min(1, elapsed / ICE_RISE_MS));
          const sink = Math.max(0, Math.min(1, (elapsed - ICE_STAY_MS) / ICE_SINK_MS));
          const scale = rise * (1 - sink);
          form.position.set(crystal.x, crystal.height + 1, crystal.y);
          form.rotation.set((index % 5 - 2) * 0.11, index * 1.8, index % 2 ? 0.16 : -0.16);
          form.scale.set(12 * scale, crystal.length * scale, 12 * scale);
          form.updateMatrix();
          mesh.setMatrixAt(index, form.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
        mesh.visible = opacity > 0;
        material.opacity = 0.88 * opacity;
      },
      dispose: () => {
        mesh.removeFromParent();
        mesh.dispose();
        geometry.dispose();
        material.dispose();
      },
    });
  }

  /** 是否已備妥原作冰塊圖集。解碼前保留既有的冰凍標記。 */
  hasFrozenMonsterArt(): boolean {
    return this.groundAtlases.has(ICE_OVERLAY);
  }

  /** 在冰凍怪物的腳下疊上冰塊。解凍、死亡及離開場景均會回收。 */
  syncFrozenMonsters(monsters: readonly BattleMonsterState[], opacity: number): void {
    const art = this.groundAtlases.get(ICE_OVERLAY);
    if (!art) return;
    const entry = art.data.actions['a0']?.dirs[0]?.[0];
    const frame = art.data.frames[typeof entry === 'number' ? entry : entry?.[0] ?? -1];
    if (!frame) return;
    const visible = new Set<number>();
    for (const monster of monsters) {
      if (!monster.statuses?.freezeMs || monster.statuses.petrifyMs > 0 || monster.bossOpacity === 0) continue;
      visible.add(monster.id);
      let ice = this.frozenMonsters.get(monster.id);
      if (!ice) {
        ice = new SpriteBillboard(art.image);
        ice.setTexture(art.image, this.groundTexture(art));
        ice.setFrame(spriteFrameRect(frame));
        ice.object3d.name = 'frozen-monster-ice';
        ice.object3d.renderOrder = 19;
        this.group.add(ice.object3d);
        this.frozenMonsters.set(monster.id, ice);
      }
      ice.object3d.scale.setScalar(0.45 * (monster.scale ?? 1) * monster.radius / 16);
      ice.object3d.position.set(monster.x, this.ground(monster.x, monster.y) + 3, monster.y);
      ice.faceCamera(this.camera);
      (ice.object3d.material as THREE.MeshBasicMaterial).opacity = 0.85 * opacity * (monster.bossOpacity ?? 1);
    }
    for (const [id, ice] of this.frozenMonsters) {
      if (visible.has(id)) continue;
      ice.object3d.removeFromParent();
      ice.dispose();
      this.frozenMonsters.delete(id);
    }
  }

  /** 共用地面圖集的貼圖。單次效果只回收各自的材質。 */
  private groundTexture(asset: SpriteAsset): THREE.Texture {
    let texture = this.groundTextures.get(asset);
    if (!texture) {
      texture = createSpriteAtlasTexture(asset.image);
      this.groundTextures.set(asset, texture);
    }
    return texture;
  }

  /** 尋找地面攻擊的圖集。初次播放前共用預載結果。 */
  private async loadGroundAtlas(id: string): Promise<SpriteAsset | undefined> {
    const existing = this.groundAtlases.get(id);
    if (existing) return existing;
    const path = this.manifest.sprites?.[id];
    if (!path) return undefined;
    const asset = await loadSpriteAsset(path);
    if (!this.disposed) this.groundAtlases.set(id, asset);
    return asset;
  }

  /** 在落點上疊一段圖集動畫。影格時間與末段淡出依原作單次特效。 */
  private addGroundImpact(point: Point, asset: SpriteAsset, options: MonsterGroundSprite, lift = 0): void {
    const action = asset.data.actions['a0'];
    const frames = action?.dirs[0];
    if (!action || !frames?.length) return;
    const frameMs = Math.max(1, action.delay) / options.playbackRate;
    const duration = frameMs * frames.length;
    const billboard = new SpriteBillboard(asset.image);
    billboard.setTexture(asset.image, this.groundTexture(asset));
    const mesh = billboard.object3d;
    const material = mesh.material as THREE.MeshBasicMaterial;
    mesh.name = 'monster-ground-impact';
    mesh.renderOrder = MONSTER_GROUND_RENDER_ORDER;
    // 地刺按落點投影在角色和地面上。地形深度不裁掉同一落點的圖集影格。
    material.depthTest = false;
    mesh.visible = false;
    mesh.position.set(point.x, this.ground(point.x, point.y) + 2 + lift, point.y + 2);
    this.group.add(mesh);
    this.effects.push({
      age: 0,
      duration,
      frame: (age, opacity) => {
        const entry = frames[Math.floor(age / frameMs)];
        const frame = asset.data.frames[typeof entry === 'number' ? entry : entry?.[0] ?? -1];
        if (!frame) return;
        billboard.setFrame(spriteFrameRect(frame));
        // setFrame 會重設縮放，須在切換影格後套用倍率。
        mesh.scale.setScalar(options.scale);
        billboard.faceCamera(this.camera);
        mesh.visible = true;
        material.opacity = opacity * Math.min(1, (duration - age) / (duration * 0.2));
      },
      dispose: () => {
        mesh.removeFromParent();
        billboard.dispose();
      },
    });
  }

  /** 在有效命中的目標上播放對應的原作光紋。 */
  addImpact(event: Extract<BattleEvent, { type: 'damage' }>): void {
    if (LENS_SKILLS.has(event.skillId)) {
      this.addLens(event);
      return;
    }
    switch (event.skillId) {
      case 'firebolt':
      case 'fire_arrow':
      case 'fire_wall':
      case 'solar_burst': this.addFireHit(event); break;
      case 'steal_coin':
      case 'greed':
        this.addCombatAtlas('fx_coin', event, 1.6, 30);
        if (event.skillId === 'steal_coin') this.addLens(event);
        break;
      case 'decrease_agi':
      case 'demoralizing_shout': {
        const burst = COMBAT_PARTICLES[`fx_${event.skillId}_hit`];
        if (burst) this.addCombatParticles({ ...event, radius: 45, fx: event.skillId, type: 'fx' }, ...burst);
        break;
      }
      case 'lord_of_vermilion':
      case 'estin': this.addStr(`str_windhit${this.windIndex++ % 3 + 1}`, event, 0.55); break;
      case 'sight':
        if (!event.part) this.addFireHit(event);
        break;
      case 'hindsight':
        if (event.element === 'fire') this.addFireHit(event);
        else if (event.element === 'wind') this.addStr(`str_windhit${this.windIndex++ % 3 + 1}`, event, 0.55);
        break;
      case 'fan_of_knives':
        this.addStr('str_dkhit', event, 0.35);
        break;
      case 'jupitel_thunder': this.addStr('str_lightning', event, 0.5); break;
      case 'acid_terror': this.addStr('str_venomsplasher', event, 0.5); break;
      case 'venom_knife': this.addVenomHit(event); break;
      case 'shield_bash': this.addShieldHit(event, 2); break;
      case 'shield_boomerang':
      case 'shield_charge': this.addShieldHit(event, 1); break;
      case 'atk_infused':
        if (event.element === 'wind') this.addStr(`str_windhit${this.windIndex++ % 3 + 1}`, event, 0.55);
        else if (event.element === 'water') this.addStr('str_freeze', event, 0.55);
        else this.addFireHit(event);
        break;
    }
  }

  /** 以原作 Ci 的火焰 STR 在命中位置播放短時特效。 */
  private addFireHit(point: Point, scale = 0.55): void {
    this.addStr(`str_firehit${this.fireHitIndex++ % 3 + 1}`, point, scale);
  }

  private addLens(point: Point): void {
    const textures = [this.fileTexture('tex_lens1'), this.fileTexture('tex_lens2')];
    if (!textures[0] || !textures[1]) return;
    const index = this.impactIndex++;
    const rays = LENS_SECTORS.map((degrees, i) => {
      const sprite = this.sprite(THREE.AdditiveBlending);
      const angle = THREE.MathUtils.degToRad(degrees + (index * 13 + i * 11) % 19 - 9);
      sprite.name = 'skill-hit-lens';
      sprite.material.map = textures[i % 2]!;
      sprite.material.rotation = -angle;
      sprite.center.set(0.5, 0);
      return { sprite, angle, life: 200 + (index * 31 + i * 53) % 150 };
    });
    this.effects.push({
      age: 0,
      duration: 350,
      frame: (age, opacity) => {
        this.cameraRight.setFromMatrixColumn(this.camera.matrixWorld, 0);
        this.cameraUp.setFromMatrixColumn(this.camera.matrixWorld, 1);
        for (const { sprite, angle, life } of rays) {
          const progress = Math.min(1, age / life);
          sprite.visible = progress < 1 && Boolean(sprite.material.map?.image);
          if (!sprite.visible) continue;
          sprite.scale.set(32 - 30 * progress, 10 + 55 * progress, 1);
          sprite.material.opacity = (1 - progress) * opacity;
          this.place(sprite, point.x, point.y, 30);
          const spread = 6 + 10 * progress;
          sprite.position.addScaledVector(this.cameraRight, Math.sin(angle) * spread);
          sprite.position.addScaledVector(this.cameraUp, Math.cos(angle) * spread);
        }
      },
      dispose: () => this.removeSprites(rays.map(({ sprite }) => sprite)),
    });
  }

  private addVenomHit(point: Point): void {
    const texture = this.fileTexture('tex_pok1');
    if (!texture) return;
    const sprites = Array.from({ length: 8 }, () => this.sprite(THREE.AdditiveBlending));
    for (const sprite of sprites) {
      sprite.material.map = texture;
      sprite.material.color.setHex(0xc89cf0);
    }
    this.effects.push({
      age: 0,
      duration: 800,
      frame: (age, opacity) => {
        const image = texture.image as HTMLImageElement | undefined;
        if (!image) return;
        this.cameraRight.setFromMatrixColumn(this.camera.matrixWorld, 0);
        this.cameraUp.setFromMatrixColumn(this.camera.matrixWorld, 1);
        for (const [i, sprite] of sprites.entries()) {
          const delay = (i * 37) % 320;
          const progress = THREE.MathUtils.clamp((age - delay) / (800 - delay), 0, 1);
          sprite.visible = progress > 0;
          sprite.material.opacity = Math.min(progress / 0.2, (1 - progress) / 0.8) * opacity;
          sprite.scale.set(image.width * 0.4, image.height * 0.4, 1);
          this.place(sprite, point.x, point.y, 0);
          sprite.position.addScaledVector(this.cameraRight, (i * 19) % 64 - 32);
          sprite.position.addScaledVector(this.cameraUp, (i * 11) % 32 + (52 + i * 12) * progress);
        }
      },
      dispose: () => this.removeSprites(sprites),
    });
  }

  private addShieldHit(point: Point, size: number): void {
    const group = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 32), new THREE.MeshBasicMaterial({
      color: 0xffd25a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    const bar = new THREE.PlaneGeometry(3, 1);
    const light = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const vertical = new THREE.Mesh(bar, light);
    const horizontal = new THREE.Mesh(bar, light);
    horizontal.rotation.z = Math.PI / 2;
    group.add(ring, vertical, horizontal);
    group.position.set(point.x, this.ground(point.x, point.y) + 2, point.y);
    this.group.add(group);
    this.effects.push({
      age: 0,
      duration: 260,
      frame: (age, opacity) => {
        const progress = age / 260;
        group.quaternion.copy(this.camera.quaternion);
        ring.scale.setScalar((8 + 22 * progress) * size);
        vertical.scale.y = horizontal.scale.y = 28 * size * (1 - progress / 2);
        ring.material.opacity = light.opacity = (1 - progress) * opacity;
      },
      dispose: () => {
        group.removeFromParent();
        ring.geometry.dispose();
        ring.material.dispose();
        bar.dispose();
        light.dispose();
      },
    });
  }

  /** 投射物的材質依技能選擇，位置沿既有的碰撞中心更新。 */
  syncSkillProjectiles(projectiles: readonly BattleProjectileState[], opacity: number): void {
    const visible = new Set<number>();
    for (const projectile of projectiles) {
      if (projectile.owner !== 'player') continue;
      let visual = this.skillProjectiles.get(projectile.id);
      if (!visual) {
        visual = this.createSkillProjectile(projectile);
        if (!visual) continue;
        this.skillProjectiles.set(projectile.id, visual);
      }
      visible.add(projectile.id);
      visual.frame(projectile, opacity);
    }
    for (const [id, visual] of this.skillProjectiles) {
      if (visible.has(id)) continue;
      visual.dispose();
      this.skillProjectiles.delete(id);
    }
  }

  /** 自訂投射物存在時，場景可跳過同 ID 的通用球體。 */
  hasSkillProjectile(id: number): boolean {
    return this.skillProjectiles.has(id);
  }

  /** 建立有盾形輪廓的兩層模型。成形與飛行共用材質外觀。 */
  private makeShieldVisual() {
    const shape = new THREE.Shape();
    shape.moveTo(-22, 27);
    shape.lineTo(22, 27);
    shape.lineTo(22, 2);
    shape.quadraticCurveTo(22, -14, 0, -28);
    shape.quadraticCurveTo(-22, -14, -22, 2);
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: 4, steps: 1, bevelThickness: 1.3, bevelSize: 1.1, bevelSegments: 1, curveSegments: 8,
    });
    const faceGeometry = new THREE.ShapeGeometry(shape);
    const rim = new THREE.MeshBasicMaterial({ color: 0xffce66, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const face = new THREE.MeshBasicMaterial({ color: 0xc26327, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.Group();
    const border = new THREE.Mesh(geometry, rim);
    const center = new THREE.Mesh(faceGeometry, face);
    center.scale.set(0.84, 0.86, 1);
    center.position.z = 5.4;
    mesh.add(border, center);
    mesh.name = 'shield-bash-model';
    this.group.add(mesh);
    return {
      mesh,
      /** 將同一透明度套用在盾緣與盾面。 */
      opacity(value: number): void {
        rim.opacity = face.opacity = value;
      },
      /** 釋放兩層盾牌共用的形狀與各自材質。 */
      dispose(): void {
        mesh.removeFromParent();
        geometry.dispose();
        faceGeometry.dispose();
        rim.dispose();
        face.dispose();
      },
    };
  }

  /** 限制盾牌和相機的夾角，保留飛行方向的同時讓盾面清楚可見。 */
  private orientShield(mesh: THREE.Group, angle: number): void {
    const cameraYaw = Math.atan2(this.camera.position.x - mesh.position.x, this.camera.position.z - mesh.position.z);
    const facing = Math.PI / 2 - angle;
    const relative = THREE.MathUtils.euclideanModulo(facing - cameraYaw + Math.PI, 2 * Math.PI) - Math.PI;
    mesh.rotation.y = cameraYaw + THREE.MathUtils.clamp(relative, -Math.PI / 3, Math.PI / 3);
  }

  /** 盾形在角色前方 60 單位聚形，發射後由飛行投射物接手。 */
  private addShieldForm(event: VisualEvent): void {
    const { targetX, targetY } = event;
    if (targetX === undefined || targetY === undefined) return;
    const shield = this.makeShieldVisual();
    const duration = event.durationMs ?? 500;
    this.effects.push({
      age: 0, duration,
      frame: (age, opacity) => {
        const { x, y } = this.playerPoint;
        const angle = Math.atan2(targetY - event.y, targetX - event.x);
        const progress = age / duration;
        const distance = 60 - Math.max(0, progress - 0.65) / 0.35 * 12;
        const shieldX = x + Math.cos(angle) * distance;
        const shieldY = y + Math.sin(angle) * distance;
        shield.mesh.position.set(shieldX, this.ground(shieldX, shieldY) + 39, shieldY);
        this.orientShield(shield.mesh, angle);
        shield.mesh.scale.setScalar(0.15 + 0.85 * progress);
        shield.opacity(Math.min(1, 4 * progress) * opacity);
      },
      dispose: shield.dispose,
    });
  }

  /** 原作投石使用 tex_stone。盾擊及衝鋒箭用與原作同方向的立體輪廓。 */
  private createSkillProjectile(projectile: BattleProjectileState): CombatFieldVisual<BattleProjectileState> | undefined {
    if (projectile.skillId === 'throw_stone') {
      const stone = this.fileTexture('tex_stone');
      if (!stone) return undefined;
      const sprite = this.sprite(THREE.NormalBlending);
      sprite.name = 'throw-stone-flight';
      sprite.material.map = stone;
      return {
        frame: (p, opacity) => {
          this.place(sprite, p.x, p.y, 34);
          sprite.scale.setScalar(23);
          sprite.material.rotation = (p.maxTtlMs - p.ttlMs) * 0.01;
          sprite.material.opacity = opacity;
          sprite.visible = Boolean(stone.image);
        },
        dispose: () => this.removeSprites([sprite]),
      };
    }
    if (projectile.skillId === 'shield_bash') {
      const shield = this.makeShieldVisual();
      return {
        frame: (p, opacity) => {
          shield.mesh.position.set(p.x, this.ground(p.x, p.y) + 39, p.y);
          this.orientShield(shield.mesh, p.angle);
          shield.opacity(opacity);
        },
        dispose: shield.dispose,
      };
    }
    if (projectile.skillId !== 'arrow_repel') return undefined;
    const trail = new THREE.CylinderGeometry(1, 20, 110, 16, 1, true);
    trail.rotateZ(-Math.PI / 2);
    trail.translate(-38, 0, 0);
    const material = new THREE.MeshBasicMaterial({
      color: 0xa6dfff, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(trail, material);
    mesh.name = 'arrow-repel-flight';
    this.group.add(mesh);
    return {
      frame: (p, opacity) => {
        mesh.position.set(p.x, this.ground(p.x, p.y) + 27, p.y);
        mesh.rotation.y = -p.angle;
        material.opacity = 0.6 * opacity * Math.min(1, p.ttlMs / 150);
      },
      dispose: () => {
        mesh.removeFromParent();
        trail.dispose();
        material.dispose();
      },
    };
  }

  /** 同步聖光環繞球及地面場，使用區域自己的位置和剩餘時間。 */
  syncSkillZones(zones: readonly BattleZoneState[], opacity: number): void {
    const active = new Set<number>();
    for (const zone of zones) {
      let visual = this.skillZones.get(zone.id);
      if (!visual) {
        visual = this.createSkillZone(zone);
        if (!visual) continue;
        this.skillZones.set(zone.id, visual);
      }
      active.add(zone.id);
      visual.frame(zone, opacity);
    }
    for (const [id, visual] of this.skillZones) {
      if (active.has(id)) continue;
      visual.dispose();
      this.skillZones.delete(id);
    }
  }

  /** 自訂環繞球和地面場存在時，場景可跳過同 ID 的通用外圈。 */
  hasSkillZone(id: number): boolean {
    return this.skillZones.has(id);
  }

  /** 聖光使用發光球。聖水、十字區域與撒菱使用各自的地面幾何。 */
  private createSkillZone(zone: BattleZoneState): CombatFieldVisual<BattleZoneState> | undefined {
    if (zone.skillId === 'ruwach') {
      const texture = this.fileTexture('tex_alpha_down');
      if (!texture) return undefined;
      const halo = this.sprite(THREE.AdditiveBlending);
      const core = this.sprite(THREE.AdditiveBlending);
      halo.name = core.name = 'ruwach-orb';
      halo.material.map = core.material.map = texture;
      halo.material.color.setHex(0x609aff);
      core.material.color.setHex(0xe7fbff);
      return {
        frame: (z, opacity) => {
          this.place(halo, z.x, z.y, 28);
          core.position.copy(halo.position);
          halo.scale.setScalar(82);
          core.scale.setScalar(27);
          halo.material.opacity = 0.57 * opacity;
          core.material.opacity = opacity;
          halo.visible = core.visible = Boolean(texture.image);
        },
        dispose: () => this.removeSprites([halo, core]),
      };
    }
    const aqua = zone.skillId === 'aqua_benedicta';
    const signum = zone.skillId === 'signum_crucis';
    const caltrops = zone.skillId === 'caltrops';
    if (!aqua && !signum && !caltrops) return undefined;
    const group = new THREE.Group();
    group.name = `${zone.skillId}-ground`;
    const material = new THREE.MeshBasicMaterial({
      color: aqua ? 0x78dfff : signum ? 0xffd36a : 0xcdd4d7,
      opacity: 0.58, transparent: true, side: THREE.DoubleSide, depthWrite: false,
    });
    const ring = new THREE.RingGeometry(aqua ? 0.78 : 0.93, 1, 40);
    const marking = caltrops ? new THREE.TetrahedronGeometry(0.22) : new THREE.PlaneGeometry(signum ? 0.12 : 0.85, 0.8);
    if (!caltrops) {
      const mesh = new THREE.Mesh(ring, material);
      mesh.rotation.x = -Math.PI / 2;
      group.add(mesh);
    }
    for (let index = 0; index < (caltrops ? 5 : 2); index++) {
      const detail = new THREE.Mesh(marking, material);
      if (caltrops) {
        const angle = index * 2.4;
        detail.position.set(Math.cos(angle) * 0.53, 0.12, Math.sin(angle) * 0.53);
        detail.rotation.y = angle;
      } else {
        detail.rotation.set(-Math.PI / 2, 0, index * Math.PI / 2);
        detail.position.y = 0.01;
        if (aqua) detail.scale.setScalar(0.34 + 0.27 * index);
      }
      group.add(detail);
    }
    this.group.add(group);
    return {
      frame: (z, opacity) => {
        group.position.set(z.x, this.ground(z.x, z.y) + 3, z.y);
        group.scale.setScalar(z.radius);
        const age = z.maxTtlMs - z.ttlMs;
        material.opacity = (0.51 + (aqua ? 0.14 * Math.sin(age * 0.008) : 0)) * opacity
          * Math.min(1, z.ttlMs / 280);
      },
      dispose: () => {
        group.removeFromParent();
        ring.dispose();
        marking.dispose();
        material.dispose();
      },
    };
  }

  /** 火球使用插值後的碰撞位置，並以區域存活時間選取原作影格。 */
  syncSightOrbs(zones: readonly BattleZoneState[], opacity: number): void {
    const sightZones = zones.filter((zone) => zone.kind === 'orbit' && zone.skillId === 'sight');
    const art = this.sightArt;
    if (!art) {
      if (sightZones.length > 0) this.loadSightAsset();
      return;
    }
    const action = art.asset.data.actions['a0'];
    const frames = action?.dirs[0];
    if (!action || !frames?.length) return;

    const active = new Set(sightZones.map((zone) => zone.id));
    for (const [id, orb] of this.sightOrbs) {
      if (active.has(id)) continue;
      orb.object3d.removeFromParent();
      orb.dispose();
      this.sightOrbs.delete(id);
    }
    for (const zone of sightZones) {
      const age = Math.max(0, zone.maxTtlMs - zone.ttlMs);
      const entry = frames[Math.floor(age / Math.max(1, action.delay)) % frames.length];
      const frame = entry === undefined ? undefined : art.asset.data.frames[Array.isArray(entry) ? entry[0]! : entry];
      if (!frame) continue;

      let orb = this.sightOrbs.get(zone.id);
      if (!orb) {
        orb = new SpriteBillboard(art.asset.image);
        orb.setTexture(art.asset.image, art.texture);
        (orb.object3d.material as THREE.MeshBasicMaterial).blending = THREE.AdditiveBlending;
        orb.object3d.name = 'sight-orb';
        this.group.add(orb.object3d);
        this.sightOrbs.set(zone.id, orb);
      }
      orb.setFrame(spriteFrameRect(frame));
      orb.object3d.scale.setScalar(SIGHT_BILLBOARD_SCALE);
      orb.faceCamera(this.camera);
      orb.object3d.position.set(zone.x, this.ground(zone.x, zone.y) + SIGHT_BILLBOARD_HEIGHT, zone.y);
      (orb.object3d.material as THREE.MeshBasicMaterial).opacity = opacity;
    }
  }

  /** 素材準備完成後，火球取代一般區域圓圈。 */
  hasSightOrb(id: number): boolean {
    return this.sightOrbs.has(id);
  }

  /** 為全部火球載入同一份圖集。 */
  private loadSightAsset(): void {
    if (this.sightAssetLoad) return;
    const path = resolveManifestSpritePath(this.manifest, 'fx_sight');
    if (!path) return;
    this.sightAssetLoad = loadSpriteAsset(path).then((asset) => {
      if (!this.disposed) {
        this.sightArt = { asset, texture: createSpriteAtlasTexture(asset.image) };
      }
    }).catch(() => undefined);
  }

  /** soul_linker Fire Wall 的每個火焰格各自播放 STR，跟隨模擬位置與存活時間。 */
  syncWalls(zones: readonly BattleZoneState[], dt: number, opacity: number): void {
    this.activeWallIds = new Set(zones.filter((zone) => zone.skillId === 'fire_wall').map((zone) => zone.id));
    for (const [id, wall] of this.walls) {
      if (this.activeWallIds.has(id)) continue;
      wall.dispose();
      this.walls.delete(id);
    }
    for (const zone of zones) {
      if (!this.activeWallIds.has(zone.id)) continue;
      this.wallPositions.set(zone.id, zone);
      const wall = this.walls.get(zone.id);
      if (wall) {
        wall.frame(wall.age % wall.duration, opacity);
        wall.age += dt;
      } else if (!this.pendingWalls.has(zone.id)) {
        this.pendingWalls.add(zone.id);
        void this.loadStr(zone.id % 2 ? 'str_firewall1' : 'str_firewall2').then((asset) => {
          if (!this.disposed && this.activeWallIds.has(zone.id)) {
            this.walls.set(zone.id, this.makeStr(asset, () => this.wallPositions.get(zone.id) ?? zone, 1.26));
          }
        }).catch(() => undefined);
      }
    }
    for (const id of this.wallPositions.keys()) {
      if (this.activeWallIds.has(id)) continue;
      this.wallPositions.delete(id);
      this.pendingWalls.delete(id);
    }
  }

  hasWall(id: number): boolean {
    return this.walls.has(id);
  }

  /** 依可見戰鬥時間推進特效。暫停時素材就緒也不會使特效老化。 */
  update(dt: number, opacity: number): void {
    this.visualElapsedMs += dt;
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const effect = this.effects[i]!;
      if (effect.age >= effect.duration) {
        effect.dispose();
        this.effects.splice(i, 1);
      } else {
        effect.frame(effect.age, opacity);
        effect.age += dt;
      }
    }
  }

  /** 回收場景建立的火球精靈、共用圖集及其餘特效。 */
  dispose(): void {
    this.disposed = true;
    for (const orb of this.sightOrbs.values()) {
      orb.object3d.removeFromParent();
      orb.dispose();
    }
    this.sightOrbs.clear();
    for (const ice of this.frozenMonsters.values()) {
      ice.object3d.removeFromParent();
      ice.dispose();
    }
    this.frozenMonsters.clear();
    this.sightArt?.texture.dispose();
    for (const visual of this.skillProjectiles.values()) visual.dispose();
    for (const visual of this.skillZones.values()) visual.dispose();
    this.skillProjectiles.clear();
    this.skillZones.clear();
    for (const effect of this.effects) effect.dispose();
    for (const wall of this.walls.values()) wall.dispose();
    for (const texture of this.textures.values()) texture.dispose();
    this.effects.length = 0;
    this.walls.clear();
    this.textures.clear();
    this.str.clear();
    this.readyStr.clear();
    this.groundAtlases.clear();
    for (const texture of this.groundTextures.values()) texture.dispose();
    this.groundTextures.clear();
    this.wallPositions.clear();
    this.pendingWalls.clear();
  }

  private sprite(blending: THREE.Blending): THREE.Sprite {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, blending }));
    sprite.visible = false;
    this.group.add(sprite);
    return sprite;
  }

  private removeSprites(sprites: readonly THREE.Sprite[]): void {
    for (const sprite of sprites) {
      sprite.removeFromParent();
      sprite.material.dispose();
    }
  }

  private fileTexture(id: string): THREE.Texture | null {
    const url = resolveManifestFxTextureUrl(this.manifest, id);
    if (!url) return null;
    let texture = this.textures.get(url);
    if (!texture) {
      texture = this.loader.load(url);
      texture.colorSpace = THREE.SRGBColorSpace;
      this.textures.set(url, texture);
    }
    return texture;
  }

  private place(sprite: THREE.Sprite, x: number, y: number, height: number): void {
    sprite.position.set(x, this.ground(x, y) + height, y);
  }

  /** 以原作落下曲線推進元素箭或落星，時長與倍率由技能事件決定。 */
  private addBolt(point: Point, frames: readonly string[], duration = BOLT_DURATION, scale = 0.55): void {
    const textures = frames.map((id) => this.fileTexture(id)).filter((texture) => texture !== null);
    if (!textures.length) return;
    const sprite = this.sprite(THREE.AdditiveBlending);
    const direction = this.boltIndex++ % 2 ? 1 : -1;
    sprite.material.depthTest = false;
    this.effects.push({
      age: 0,
      duration,
      frame: (age, opacity) => {
        const pose = mageBoltPose(age, textures.length, direction, duration);
        const texture = textures[pose.frame]!;
        const image = texture.image as HTMLImageElement | undefined;
        sprite.visible = Boolean(image);
        sprite.material.map = texture;
        sprite.material.opacity = pose.opacity * opacity;
        if (image) sprite.scale.set(scale * image.width, scale * image.height, 1);
        // 原作 placeOverlay：整個箭術在落點的投影平面上位移與旋轉。
        sprite.material.rotation = pose.rotation;
        this.boltRight.setFromMatrixColumn(this.camera.matrixWorld, 0);
        this.boltUp.setFromMatrixColumn(this.camera.matrixWorld, 1);
        sprite.position.set(point.x, this.ground(point.x, point.y), point.y);
        sprite.position.addScaledVector(this.boltRight, pose.offset).addScaledVector(this.boltUp, pose.height);
      },
      dispose: () => this.removeSprites([sprite]),
    });
  }

  private loadStr(id: string): Promise<StrAnimationAsset> {
    let pending = this.str.get(id);
    if (!pending) {
      pending = sharedStrLoader.loadAnimation(this.manifest, id);
      this.str.set(id, pending);
      void pending.then((asset) => {
        if (!this.disposed) this.readyStr.set(id, asset);
      }, () => this.str.delete(id));
    }
    return pending;
  }

  /** 將特效放在世界座標，並支援從指定時間開始播放。 */
  private addStr(id: string, point: Point, scale: number, options?: StrVisualOptions): void {
    if (!this.manifest.str?.[id]) return;
    const ready = this.readyStr.get(id);
    if (ready) {
      this.effects.push(this.makeStr(ready, () => point, scale, options));
      return;
    }
    void this.loadStr(id).then((asset) => {
      if (!this.disposed) this.effects.push(this.makeStr(asset, () => point, scale, options));
    }).catch(() => undefined);
  }

  /** 怪物落點的附屬 STR 和主圖集使用相同圖層。其他 STR 依場景深度繪製。 */
  private makeStr(
    asset: StrAnimationAsset, anchor: () => Point, scale: number, { startMs = 0, monsterGround }: StrVisualOptions = {},
  ): Visual {
    const sprites = asset.data.layers.map(() => {
      const sprite = this.sprite(THREE.NormalBlending);
      sprite.name = asset.id;
      if (monsterGround) {
        sprite.material.depthTest = false;
        sprite.renderOrder = MONSTER_GROUND_RENDER_ORDER;
      }
      return sprite;
    });
    return {
      age: startMs,
      duration: Math.max(1, strAnimationDuration(asset.data) * 1000),
      frame: (age, opacity) => {
        const point = anchor();
        const poses = sampleStrAnimation(asset.data, age / 1000);
        const back = this.camera.getWorldDirection(this.cameraBack).negate();
        const horizontal = Math.hypot(back.x, back.z);
        const ground = this.ground(point.x, point.y);
        for (const [i, sprite] of sprites.entries()) {
          const pose = poses[i];
          const image = pose && asset.images[i]?.[pose.texture];
          sprite.visible = Boolean(pose?.visible && image);
          if (!pose || !image || !sprite.visible) continue;
          let texture = this.textures.get(image);
          if (!texture) {
            texture = new THREE.Texture(image);
            texture.colorSpace = THREE.SRGBColorSpace;
            texture.needsUpdate = true;
            this.textures.set(image, texture);
          }
          sprite.material.map = texture;
          sprite.material.rotation = -pose.rotation;
          sprite.material.blending = pose.additive ? THREE.AdditiveBlending : THREE.NormalBlending;
          sprite.material.opacity = pose.opacity * opacity;
          sprite.material.color.setHex(pose.color);
          // 原作 sG / emit 從特效落點取地形高度，再沿相機右向與直立軸展開。
          const offsetX = pose.x * scale / Math.max(horizontal, 0.001);
          sprite.position.set(
            point.x + back.x * 28 + back.z * offsetX,
            ground + back.y * 28 - pose.y * scale / Math.max(0.5, horizontal),
            point.y + back.z * 28 - back.x * offsetX,
          );
          sprite.scale.set(pose.width * scale, pose.height * scale, 1);
        }
      },
      dispose: () => this.removeSprites(sprites),
    };
  }

  private addNapalm(event: VisualEvent): void {
    const geometry = new THREE.RingGeometry(0.78, 1, 32);
    const material = new THREE.MeshBasicMaterial({
      color: 0xc8a8ff, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const pulse = new THREE.Mesh(geometry, material);
    pulse.rotation.x = -Math.PI / 2;
    pulse.position.set(event.x, this.ground(event.x, event.y) + 4, event.y);
    this.group.add(pulse);
    const texture = this.fileTexture('tex_alpha_down');
    const sparks = texture ? Array.from({ length: 10 }, () => this.sprite(THREE.AdditiveBlending)) : [];
    this.effects.push({
      age: 0,
      duration: 380,
      frame: (age, opacity) => {
        const progress = age / 380;
        pulse.scale.setScalar(Math.max(30, event.radius) * (0.25 + 0.75 * progress));
        material.opacity = Math.max(0, 1 - age / 300) * opacity;
        for (const [i, spark] of sparks.entries()) {
          const angle = i * 2.4;
          const distance = (0.8 + i / 10 * 0.8) * event.radius * progress;
          spark.visible = Boolean(texture?.image);
          spark.material.map = texture;
          spark.material.color.setHex(0xe0caff);
          spark.material.opacity = (1 - progress) * opacity;
          spark.scale.setScalar(14 - 10 * progress);
          this.place(spark, event.x + Math.cos(angle) * distance, event.y + Math.sin(angle) * distance, 20 + 24 * progress);
        }
      },
      dispose: () => {
        pulse.removeFromParent();
        geometry.dispose();
        material.dispose();
        this.removeSprites(sparks);
      },
    });
  }

  /** 預載聖靈共用的粒子影格。場景釋放時一併釋放貼圖。 */
  private async loadSoulTexture(): Promise<THREE.Texture | undefined> {
    const path = this.manifest.sprites?.['fx_particle1'];
    if (!path) return undefined;
    const asset = await loadSpriteAsset(path);
    if (this.disposed) return undefined;
    const first = asset.data.actions['a0']?.dirs[0]?.[0];
    const rect = first === undefined ? undefined : asset.data.frames[typeof first === 'number' ? first : first[0]!];
    if (!rect) return undefined;
    const [x = 0, y = 0, width = 0, height = 0] = rect;
    const texture = new THREE.Texture(asset.image);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.repeat.set(width / asset.image.width, height / asset.image.height);
    texture.offset.set(x / asset.image.width, 1 - (y + height) / asset.image.height);
    texture.needsUpdate = true;
    this.textures.set(asset.image, texture);
    this.soulTexture = texture;
    return texture;
  }

  /** 軌跡從收到出手事件開始計時。素材晚到時從當前位置顯示。 */
  private addSoul(source: Point, target: Point, index: number): void {
    if (this.soulTexture) {
      this.showSoulFlight(source, target, index, this.soulTexture, 0);
      return;
    }
    const launchedAt = this.visualElapsedMs;
    void this.soulTextureReady.then((texture) => {
      if (texture && !this.disposed) {
        this.showSoulFlight(source, target, index, texture, this.visualElapsedMs - launchedAt);
      }
    });
  }

  /** 建立仍有可見時間的聖靈與尾跡。頭部與每粒尾跡都有原作時限。 */
  private showSoulFlight(source: Point, target: Point, index: number, texture: THREE.Texture, age: number): void {
    const duration = SOUL_STRIKE_FLIGHT_MS + (SOUL_TRAIL_COUNT - 1) * SOUL_TRAIL_DELAY;
    if (age >= duration) return;
    const sprites = Array.from({ length: SOUL_TRAIL_COUNT }, (_, i) =>
      this.sprite(i === 0 ? THREE.NormalBlending : THREE.AdditiveBlending));
    for (const sprite of sprites) {
      sprite.material.map = texture;
      sprite.material.color.setHex(0xdfe6ff);
    }
    this.effects.push({
      age,
      duration,
      frame: (age, opacity) => {
        for (const [i, sprite] of sprites.entries()) {
          const progress = (age - i * SOUL_TRAIL_DELAY) / SOUL_STRIKE_FLIGHT_MS;
          sprite.visible = progress > 0 && progress < 1;
          if (!sprite.visible) continue;
          const pose = mageSoulPose(source, target, index, progress);
          const size = 64 * (1 + 3 * progress) * (1 - i * 0.12);
          sprite.scale.set(size, size, 1);
          sprite.material.opacity = (1 - i * 0.17) * opacity;
          this.place(sprite, pose.x, pose.y, pose.height);
        }
      },
      dispose: () => this.removeSprites(sprites),
    });
  }
}
