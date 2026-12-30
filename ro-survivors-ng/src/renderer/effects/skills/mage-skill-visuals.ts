import { HitLensPool, LENS_SECTORS } from './hit-lens-pool';
import { paperdollDirection } from '../../sprites/paperdoll-animation';
import * as THREE from 'three';
import { COMBAT_ATLAS, COMBAT_CAST_SPARKS, COMBAT_PARTICLES, COMBAT_STR, COMBAT_WAVES } from './combat-skill-art';
import type {
  BattleEvent, BattleMonsterState, BattleProjectileState, BattleZoneState, MonsterGroundSprite,
} from '@game/presentation';
import { createSpriteAtlasTexture, SpriteBillboard, spriteFrameRect } from '../../sprites/sprite-billboard';
import type { AssetManifest } from '../../resources/manifest.types';
import type { SpriteAsset } from '../../resources/sprite.types';
import type { StrAnimationAsset } from '../../resources/str.types';
import { SkillFieldVisuals } from './skill-field-visuals';
import type { BattleRenderServices } from '../../scene/battle-render-services';

/** 綁定技能特效的畫面依賴。各場景分別建立及釋放實例。 */
export function bindMageSkillVisuals(services: BattleRenderServices) {
  const {
    loadSpriteAsset, resolveManifestFxTextureUrl, resolveManifestSpritePath, sampleStrAnimation,
    sharedStrLoader, strAnimationDuration, ELEMENT_BOLT_FLIGHT_MS, LIGHTNING_STR_START_MS,
    SOUL_STRIKE_FLIGHT_MS,
  } = services;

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

  const BOLT_DURATION = ELEMENT_BOLT_FLIGHT_MS;
  const SIGHT_BILLBOARD_HEIGHT = 25;
  const SIGHT_BILLBOARD_SCALE = 1.8;
  const BOLT_OFFSET = 2.2 * 32;
  const BOLT_FALL_HEIGHT = 640;
  const SOUL_TRAIL_DELAY = 20;
  const SOUL_TRAIL_COUNT = 5;
  // 原作 Ft 與 Ba.LENS 使用同一組光紋。
  const LENS_SKILLS = new Set([
    'bash', 'arrow_shower', 'holy_smite', 'napalm', 'holy_light', 'atk_bow', 'double_strafe', 'arrow_repel', 'throw_stone', 'shuriken', 'kunai', 'huuma',
    'atk_shuriken', 'spear_boomerang', 'beast_strafing', 'phantasmic_arrow', 'arrow_vulcan', 'finger_offensive', 'axe_boomerang',
    'atk_sword', 'atk_twohand', 'atk_axe', 'atk_axe2', 'atk_spear', 'atk_lance', 'atk_dagger', 'atk_blunt',
    'atk_katar', 'atk_book', 'atk_whip', 'sword_dance', 'arcane_shot', 'auto_counter', 'holy_cross',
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
  function mageBoltPose(age: number, textureCount: number, direction: number, duration = BOLT_DURATION) {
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
  function mageSoulPose(source: Point, target: Point, index: number, progress: number) {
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
  class MageSkillVisuals {
    private readonly fieldVisuals: SkillFieldVisuals;
    private readonly effects: Visual[] = [];
    private readonly sightOrbs = new Map<number, SpriteBillboard>();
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
    private readonly lensPool: HitLensPool;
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
      this.lensPool = new HitLensPool(group, () => this.sprite(THREE.AdditiveBlending),
        sprites => this.removeSprites(sprites));
      this.fieldVisuals = new SkillFieldVisuals(group, camera, ground, {
        fileTexture: (id) => this.fileTexture(id),
        sprite: (blending) => this.sprite(blending),
        place: (sprite, x, y, height) => this.place(sprite, x, y, height),
        removeSprites: (sprites) => this.removeSprites(sprites),
      });
      for (const id of TIMED_STR_IDS) {
        if (this.manifest.str?.[id]) void this.loadStr(id).catch(() => undefined);
      }
      // 火箭術、冰箭術與流星的貼圖提前載入，第一次施放就能看到完整特效。
      if (this.manifest.fxTextures) for (const id of [...FIRE_BOLT_FRAMES, 'tex_icearrow', 'tex_pok3']) this.fileTexture(id);
      for (const id of [...MONSTER_GROUND_PRELOAD, ICE_OVERLAY, 'fx_arrow', 'fx_coin']) {
        void this.loadGroundAtlas(id).catch(() => undefined);
      }
      this.soulTextureReady = this.loadSoulTexture().catch(() => undefined);
      const cartPath = this.manifest.carts?.[0];
      if (cartPath) void loadSpriteAsset(cartPath).then((asset) => {
        if (!this.disposed) this.defaultCart = asset;
      }).catch(() => undefined);
    }

    /** 透過場景的可見時間排程。切換場景會一併清除尚未發出的攻擊。 */
    private afterImpact(delay: number, play: () => void): void {
      if (delay === 0) return play();
      const cue: Visual = {
        age: 0, duration: Infinity, dispose: () => undefined,
        frame: age => {
          if (age < delay) return;
          cue.duration = 0;
          play();
        },
      };
      this.effects.push(cue);
    }

    /** 在雷雲與受擊點之間連接兩層折線，保留原作雷雲及電擊火花。 */
    private strikeArc(point: Point, index: number): void {
      const path = new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) =>
        new THREE.Vector3(point.x + (i ? Math.sin(i * 6.9 + index) * 27 + (i % 2 ? -9 : 8) : 0),
          this.ground(point.x, point.y) + 10 + 31 * i, point.y)), false, 'centripetal');
      const beams = [3, 9].map(radius => {
        const mesh = new THREE.Mesh(new THREE.TubeGeometry(path, 28, radius, 5),
          new THREE.MeshBasicMaterial({ color: radius === 3 ? 0xf9ffff : 0x4979ff, transparent: true, depthWrite: false }));
        this.group.add(mesh);
        return mesh;
      });
      this.effects.push({
        age: 0, duration: 320,
        frame: (age, opacity) => beams.forEach((beam, i) => {
          beam.material.opacity = opacity * (i ? 0.48 : 1) * Math.min(1, (320 - age) / 100);
        }),
        dispose: () => beams.forEach(beam => {
          beam.removeFromParent();
          beam.geometry.dispose();
          beam.material.dispose();
        }),
      });
    }

    /** 以短暫的亮軌連接出手與命中，避免煙塵遮住高速箭矢和子彈。 */
    private shotTrail(from: Point, to: Point, color: number, width: number): void {
      const path = new THREE.LineCurve3(
        new THREE.Vector3(from.x, this.ground(from.x, from.y) + 42, from.y),
        new THREE.Vector3(to.x, this.ground(to.x, to.y) + 22, to.y),
      );
      const ray = new THREE.Mesh(new THREE.TubeGeometry(path, 2, width, 5),
        new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, depthTest: false }));
      ray.renderOrder = 25;
      this.group.add(ray);
      this.effects.push({
        age: 0, duration: 235,
        frame: (age, opacity) => { ray.material.opacity = (1 - age / 235) * opacity; },
        dispose: () => { ray.removeFromParent(); ray.geometry.dispose(); ray.material.dispose(); },
      });
    }

    /** 依職業原招拆開出手、彈道與爆點。遠距離時仍在角色附近保留可見的起手。 */
    private signature(event: VisualEvent, player: Point, cart?: SpriteAsset): void {
      const skill = event.fx.slice('signature_'.length);
      if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        this.addLens(event);
        return;
      }
      const scale = Math.min(1, 155 / (Math.hypot(event.x - player.x, event.y - player.y) || 1));
      const x = player.x + (event.x - player.x) * scale;
      const y = player.y + (event.y - player.y) * scale;
      const center = { ...event, x, y };
      if (skill === 'sword_dance') this.addSwordDance({ ...center, x: player.x, y: player.y, radius: 155, durationMs: 900 });
      if (skill === 'mammonite') this.addCoinRain({ ...center, radius: 125, durationMs: 900 });
      if (skill === 'cart_revolution') this.addThrownCart({ ...event, x: player.x, y: player.y, targetX: x, targetY: y, durationMs: 440 }, cart ?? this.defaultCart);
      const count = skill === 'rapid_shower' || skill === 'arrow_shower' ? 9 :
        skill === 'double_strafe' || skill === 'firebolt' || skill === 'shuriken' ? 6 : 3;
      for (let i = 0; i < count; i++) {
        const point = { ...center, x: x + [0, -64, 64, -30, 30, 0, -75, 75, 0][i]!, y: y + (i % 3 - 1) * 32 };
        const flight = { ...point, x: player.x, y: player.y, targetX: point.x, targetY: point.y, durationMs: 380 };
        this.afterImpact(i * (count === 3 ? 138 : 55), () => {
          switch (skill) {
            case 'firebolt':
              this.addBolt(point, FIRE_BOLT_FRAMES, 420, 1.1);
              this.afterImpact(305, () => this.addFireHit(point, 0.9));
              break;
            case 'lightning':
              this.strikeArc(point, i);
              this.addStr('str_lightning', point, 0.8, { startMs: LIGHTNING_STR_START_MS });
              this.addStr('str_windhit1', point, 0.9);
              break;
            case 'bash':
              this.addCombatWave({ ...point, radius: 230 }, player, 0xffb057, 230);
              this.addStr('str_setsudan', point, 1.25);
              this.addStr('str_dkhit', point, 1.1);
              this.addCombatParticles(point, 'tex_alpha_down', 0xffdfac, 15, 450);
              break;
            case 'sword_dance': this.addStr('str_setsudan', point, 0.95); break;
            case 'double_strafe':
              this.shotTrail(player, point, 0xc4ffbc, 2.3);
              this.addSkillArrow({ ...flight, fx: i % 2 ? 'fx_double_strafe_left' : 'fx_double_strafe_right' }, 1.55);
              this.afterImpact(335, () => this.addLens(point));
              break;
            case 'arrow_shower':
              this.addSkillArrow({ ...point, fx: 'fx_arrow_rain', targetX: point.x, targetY: point.y }, 1.45);
              this.afterImpact(300, () => this.addStr('str_dust', point, 0.45));
              break;
            case 'holy_light':
              this.addCombatColumns(point, [[30, 56, 290, 'tex_ring_white', 0xffeea0]]);
              this.addStr('str_holyhit', point, 1);
              break;
            case 'holy_smite': this.addStr('str_cross', point, 1); this.addShieldHit(point, 95); break;
            case 'envenom': this.addCombatAtlas('fx_poisonhit', point, 1.8); this.addVenomHit(point); this.addCombatParticles(point, 'tex_pok1', 0xd050ff, 12, 760); break;
            case 'throw_stone':
            case 'shuriken':
              this.addCombatFlight(flight, skill === 'shuriken' ? 'tex_shuriken' : 'tex_stone');
              this.afterImpact(380, () => this.addStr(skill === 'shuriken' ? 'str_dkb1' : 'str_dust', point, 0.65));
              break;
            case 'mammonite': this.addStr('str_maemor', point, 0.95); break;
            case 'cart_revolution': this.afterImpact(300, () => this.addStr('str_cartrevolution', point, 0.9)); break;
            case 'tornado_kick':
              this.addCombatWave({ ...point, radius: 190 }, player, 0xd3f2ff, undefined, 'tex_stormkick');
              this.addStr('str_windhit2', point, 0.6);
              break;
            case 'heel_drop':
              this.addStr('str_counter', point, 1);
              this.addStr('str_counter_bottom', point, 1);
              break;
            case 'flaming_petals': this.addStr('str_firehit', point, 1.3); this.addCombatParticles(point, 'tex_pok1', 0xff6529, 15, 750); break;
            case 'triple_action':
              this.shotTrail(player, point, 0xffe695, 4);
              this.addCombatAtlas('fx_magicbullet', point, 1.9);
              this.addCombatParticles(point, 'tex_pok2', 0xffc84a, 9, 420);
              break;
            case 'rapid_shower':
              this.shotTrail(player, point, 0xff935c, 1.8);
              this.addCombatAtlas('fx_rapidshower', point, 1.2);
              this.addLens(point);
              break;
          }
        });
      }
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
      if (event.fx.startsWith('signature_')) {
        this.signature(event, player, cart);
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
        case 'fx_scatter_area': break; // 地面範圍提示由 BattleCastVisuals 繪製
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
    private addSkillArrow(event: VisualEvent, size = 0.7): void {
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
      const duration = rising ? 230 : falling ? (size > 1 ? 310 : 150) : event.durationMs ?? 180;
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
            mesh.scale.setScalar(size);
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
          if (event.fx.startsWith('signature_')) mesh.scale.setScalar(1.65);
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
          const width = event.fx.startsWith('signature_') ? 59 : 32;
          sprite.scale.set(width, width, 1);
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

    /** 預載兩張命中貼圖並借出一個同材質的精靈。整組留在回收池，不推進命中序號。 */
    prepareHitLens(): THREE.Sprite | undefined {
      if (this.disposed) return undefined;
      const first = this.fileTexture('tex_lens1');
      const second = this.fileTexture('tex_lens2');
      if (!first || !second) return undefined;
      const sprites = this.lensPool.acquire();
      this.lensPool.release(sprites);
      const source = sprites[0]!;
      source.material.map = first;
      return source;
    }

    /** 疊加兩種鏡頭光芒。任一貼圖缺失時略過整組光芒。 */
    private addLens(point: Point): void {
      const textures = [this.fileTexture('tex_lens1'), this.fileTexture('tex_lens2')];
      if (!textures[0] || !textures[1]) return;
      const index = this.impactIndex++;
      const sprites = this.lensPool.acquire();
      const rays = LENS_SECTORS.map((degrees, i) => {
        const sprite = sprites[i]!;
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
        dispose: () => this.lensPool.release(sprites),
      });
    }

    /** 在毒性命中點播放共用同一貼圖的加色粒子。 */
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

    /** 依命中尺寸建立護盾的金色衝擊環。 */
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
      this.fieldVisuals.syncSkillProjectiles(projectiles, opacity);
    }

    /** 自訂投射物存在時，場景可跳過同 ID 的通用球體。 */
    hasSkillProjectile(id: number): boolean {
      return this.fieldVisuals.hasSkillProjectile(id);
    }

    /** 盾形在角色前方 60 單位聚形，發射後由飛行投射物接手。 */
    private addShieldForm(event: VisualEvent): void {
      const { targetX, targetY } = event;
      if (targetX === undefined || targetY === undefined) return;
      const shield = this.fieldVisuals.makeShieldVisual();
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
          this.fieldVisuals.orientShield(shield.mesh, angle);
          shield.mesh.scale.setScalar(0.15 + 0.85 * progress);
          shield.opacity(Math.min(1, 4 * progress) * opacity);
        },
        dispose: shield.dispose,
      });
    }

    /** 同步聖光環繞球及地面場，使用區域自己的位置和剩餘時間。 */
    syncSkillZones(zones: readonly BattleZoneState[], opacity: number): void {
      this.fieldVisuals.syncSkillZones(zones, opacity);
    }

    /** 自訂環繞球和地面場存在時，場景可跳過同 ID 的通用外圈。 */
    hasSkillZone(id: number): boolean {
      return this.fieldVisuals.hasSkillZone(id);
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

    /** 判斷火牆是否已建立視覺物件，讓場景決定是否繪製替代效果。 */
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
      if (this.disposed) return;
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
      this.fieldVisuals.dispose();
      for (const effect of this.effects) effect.dispose();
      this.lensPool.dispose();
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

    /** 建立隱藏的透明精靈，交由個別技能在首個有效影格顯示。 */
    private sprite(blending: THREE.Blending): THREE.Sprite {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, blending }));
      sprite.visible = false;
      this.group.add(sprite);
      return sprite;
    }

    /** 移除技能精靈並釋放材質，貼圖仍由場景快取管理。 */
    private removeSprites(sprites: readonly THREE.Sprite[]): void {
      for (const sprite of sprites) {
        sprite.removeFromParent();
        sprite.material.dispose();
      }
    }

    /** 基礎技能圖層沒有刺客專屬管線。 */
    async preloadAssassinTalents(_renderer: THREE.WebGLRenderer, _scene: THREE.Scene): Promise<void> {}

    /** 基礎圖層沒有冰牢素材。天賦圖層可覆寫預載。 */
    preloadIcePrison(): void {}

    /** 讀取與投石共用的原作石材貼圖。 */
    ironwallStoneTexture(): THREE.Texture | null {
      return this.fileTexture('tex_stone');
    }

    /** 子類別可先載入雙頁詠唱使用的魔法書。 */
    preloadDoublePage(_ceiling: import('./double-page-chant-visuals').WizardCeiling): void {}

    /** 子類別可在當格補充試玩專屬出手與接觸音效。 */
    drainWizardCues(): readonly import('./wizard-talent-visuals').WizardCue[] { return []; }

    /** 依素材網址共用場景貼圖。索引缺少指定素材時回傳空值。 */
    protected fileTexture(id: string): THREE.Texture | null {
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

    /** 將地圖平面座標與離地高度轉換為場景位置。 */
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

    /** 共用進行中的 STR 載入。失敗後允許重試，卸載後略過快取更新。 */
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

    /** 借用已預載的原作雷系素材。未就緒時由天賦在下一格重試。 */
    protected needleStrSources(): readonly [StrAnimationAsset, StrAnimationAsset] | undefined {
      const lightning = this.readyStr.get('str_lightning'), storm = this.readyStr.get('str_thunderstorm');
      if (lightning && storm) return [lightning, storm];
      return undefined;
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

    /** 在念力命中點建立貼地脈衝與向外擴散的光效。 */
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
      // 原始粒子的外緣透明度很低。只在載入時疊印光核，保留全域特效透明度和每幀的繪製次數。
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (context && asset.image.width && width && height) {
        for (let i = 0; i < 3; i++) {
          context.drawImage(asset.image, x, y, width, height, 0, 0, width, height);
        }
      }
      const texture = context ? new THREE.CanvasTexture(canvas) : new THREE.Texture(asset.image);
      texture.colorSpace = THREE.SRGBColorSpace;
      if (!context) {
        texture.repeat.set(width / asset.image.width, height / asset.image.height);
        texture.offset.set(x / asset.image.width, 1 - (y + height) / asset.image.height);
      }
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
      // 粒子圖外緣的 RGB 是黑色。一般混合會把黑邊畫成方框，所以頭部與尾跡都用加色混合，黑色不會留痕。
      const sprites = Array.from({ length: SOUL_TRAIL_COUNT }, () => this.sprite(THREE.AdditiveBlending));
      for (const sprite of sprites) {
        // 水面與透明精靈同層時會依鏡頭距離排序。整條彈道排在水面之後、角色之前。
        sprite.renderOrder = 1;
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
            sprite.material.opacity = (1 - i * 0.11) * opacity;
            this.place(sprite, pose.x, pose.y, pose.height);
          }
        },
        dispose: () => this.removeSprites(sprites),
      });
    }
  }

  return { mageBoltPose, mageSoulPose, MageSkillVisuals };
}
