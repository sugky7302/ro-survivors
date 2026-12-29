import { PaperdollAnimationClock, paperdollDirection } from './paperdoll-animation';
import * as THREE from 'three';
import { monsterFlashUniform } from '../effects/hit-feedback/battle-hit-sparks';
import type { BattleHitFeedback, MonsterImpactPose } from '../effects/battle-hit-feedback';
import type { BattleSpriteBatches } from './battle-sprite-batches';
import type { bindStagePresentation } from '../stages/registry';
import type { BattleEvent, BattleMonsterState, BattleState } from '@game/presentation';
import {
  BILLBOARD_SCALE, SpriteBillboard, createSpriteAtlasTexture, spriteFrameRect, type SpriteFrameRect,
} from './sprite-billboard';
import type { AssetManifest } from '../resources/manifest.types';
import type { SpriteAsset } from '../resources/sprite.types';
import type { BattleRenderServices } from '../scene/battle-render-services';
import type { bindMonsterGroundAura } from './monster-ground-aura';

/** 擴充模式（E3）：怪物冰凍／睡眠／詛咒／沉默的場景辨識提示（頭頂標記與精靈著色）。 */
export interface MonsterStatusVisualSpec {
  readonly id: 'freeze' | 'sleep' | 'curse' | 'silence';
  readonly glyph: string;
  readonly bgColor: string;
  readonly borderColor: string;
  readonly tint: number;
}

/** 綁定怪物的畫面依賴。各場景分別建立及釋放實例。 */
export function bindBattleMonsterVisuals(services: BattleRenderServices,
  layers: ReturnType<typeof bindStagePresentation>
    & ReturnType<typeof bindMonsterGroundAura>) {
  const {
    getMonster, MonsterTier, loadSpriteAsset, resolveManifestSpritePath, BattlePhase,
    MONSTER_ATTACK_ANIMATION_MS, MONSTER_HURT_ANIMATION_MS,
  } = services;
  const {
    stageArt,
    compositeMonsterTint, MonsterGroundAura,
  } = layers;

  /** 怪物生成時已套用資料倍率及精英倍率。 */
  function monsterScale(monster: BattleMonsterState): number {
    return monster.scale ?? 1;
  }

  /** 取得當前優先顯示的異常狀態標記。 */
  function monsterStatusVisual(
    statuses?: BattleMonsterState['statuses'],
  ): MonsterStatusVisualSpec | null {
    if (!statuses) return null;
    if ((statuses.freezeMs ?? 0) > 0) {
      return { id: 'freeze', glyph: '❄', bgColor: '#1a4f7a', borderColor: '#8ce8ff', tint: 0x9fd8ff };
    }
    if ((statuses.sleepMs ?? 0) > 0) {
      return { id: 'sleep', glyph: '☾', bgColor: '#3b2a6e', borderColor: '#b79dff', tint: 0xbdb3ff };
    }
    if ((statuses.curseMs ?? 0) > 0) {
      return { id: 'curse', glyph: '✦', bgColor: '#5c1428', borderColor: '#ff6e8a', tint: 0xff9eb0 };
    }
    if ((statuses.silenceMs ?? 0) > 0) {
      return { id: 'silence', glyph: '⊘', bgColor: '#2b3648', borderColor: '#d2dbe8', tint: 0xc8d8ec };
    }
    return null;
  }

  /** 產生一張可由同狀態怪物重用的頭頂圖示貼圖。 */
  function createMonsterStatusTexture(spec: MonsterStatusVisualSpec): THREE.CanvasTexture | null {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 48;
    canvas.height = 48;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.beginPath();
    ctx.arc(24, 24, 20, 0, Math.PI * 2);
    ctx.fillStyle = spec.bgColor;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = spec.borderColor;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(spec.glyph, 24, 25);
    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    return texture;
  }

  /** 使用怪物資料色。原作只為菁英或有專屬光暈資料的怪物加上底色。 */
  function monsterBaseTint(monster: Pick<BattleMonsterState, 'defId' | 'elite'>): number {
    const def = getMonster(monster.defId);
    const tint = def?.tint ?? 0xffffff;
    if (tint !== 0xffffff) return tint;
    if (monster.elite) return 0xffe9a0;
    if (def?.aura === undefined) return tint;
    const aura = def.aura;
    // 原作 QV 將光暈的 RGB 各通道混入 45% 白色。
    /** 將指定色彩通道調到原作光暈底色。 */
    const lighten = (shift: number): number => Math.round(((aura >> shift) & 255) * 0.55 + 255 * 0.45);
    return (lighten(16) << 16) | (lighten(8) << 8) | lighten(0);
  }

  /** 精靈色調以瞬間閃白與受擊色優先，再依原作處理冰凍等狀態。 */
  function monsterSpriteTint(
    baseTint: number, monster: Pick<BattleMonsterState, 'statuses' | 'hitFlashMs'>,
    statusVisual: MonsterStatusVisualSpec | null, whiteFlash: boolean,
  ): number {
    const { statuses } = monster;
    if (whiteFlash) return 0xffffff;
    if (monster.hitFlashMs > 0) return 0xff7070;
    if (!statuses) return baseTint;
    if (statuses.petrifyMs > 0) return 0x8c8c8c;
    if (statuses.freezeMs > 0) return 0x9fd8ff;
    if (statuses.slowMs > 0) return 0xb0dcff;
    if (statuses.poisonMs > 0) return 0xd49cff;
    if (statuses.vulnMs > 0) return 0xc8b4f0;
    if (statuses.markedMs > 0) return 0xffb0b0;
    return statusVisual?.tint ?? baseTint;
  }

  /** 怪物影格保留原始裁切範圍和圖集指定的世界縮放。 */
  interface MonsterSpriteFrame extends SpriteFrameRect {
    readonly sourceScale: number;
  }

  const MonsterSpriteAction = {
    Idle: 'idle',
    Walk: 'walk',
    Attack: 'attack',
    Hurt: 'hurt',
    Die: 'die',
  } as const;

  /** 怪物活動精靈可播放的原作動作。 */
  type MonsterSpriteAction = (typeof MonsterSpriteAction)[keyof typeof MonsterSpriteAction];

  // 原始影格來自圖集。重用矩形也讓同一影格共用 GPU 幾何。
  const monsterFrameRects = new WeakMap<readonly number[], MonsterSpriteFrame>();

  // 原作 mJ 使用 wr 將不同圖集的動作調整成固定總時長。
  const MONSTER_WALK_ANIMATION_MS = 700 / 1.3;
  const MONSTER_DEATH_ANIMATION_MS = 700;
  // 這些圖集以站立或受擊影格開場。索引指向第一格明確的爆裂、沉落或側倒。
  const deathPoseIndexByImage: Readonly<Record<string, number>> = {
    'poring.png': 1,
    'fabre.png': 4,
    'lunatic.png': 6,
  };

  /** 選擇當下的動作與使用該動作的時間。無攻擊或受擊時沿用原作 move 狀態。 */
  function monsterAction(monster: BattleMonsterState, idle = false): MonsterSpriteAction {
    if (monster.bossAttackAnimMs !== undefined || monster.rangedAttackAnimMs !== undefined ||
        monster.meleeAttackAnimMs !== undefined) return 'attack';
    if (monster.hurtAnimMs !== undefined) return 'hurt';
    return idle ? 'idle' : 'walk';
  }

  /** 取得原作的鏡頭相對方向。舊狀態缺少垂直朝向時可用速度推算。 */
  function monsterDirection(monster: BattleMonsterState, cameraYaw: number): number {
    if (monster.facingY !== undefined) return paperdollDirection(monster.facingX, monster.facingY, cameraYaw);
    const moving = monster.vx !== 0 || monster.vy !== 0;
    return paperdollDirection(moving ? monster.vx : monster.facingX, moving ? monster.vy : 0, cameraYaw);
  }

  /** 依圖集方向選取影格。一次性動作在結束後停在最後一格。 */
  function monsterSpriteFrame(
    asset: SpriteAsset, action: MonsterSpriteAction, direction: number, elapsedMs: number,
  ): MonsterSpriteFrame | undefined {
    const { actions, frames } = asset.data;
    const animation = actions[action] ?? actions['idle'] ?? Object.values(actions)[0];
    if (!animation?.dirs.length) return undefined;
    const sequence = animation.dirs[direction % animation.dirs.length] ?? animation.dirs[0];
    if (!sequence?.length) return undefined;
    const total = action === MonsterSpriteAction.Walk ? MONSTER_WALK_ANIMATION_MS
      : action === MonsterSpriteAction.Attack ? MONSTER_ATTACK_ANIMATION_MS
      : action === MonsterSpriteAction.Hurt ? MONSTER_HURT_ANIMATION_MS
      : action === MonsterSpriteAction.Die ? MONSTER_DEATH_ANIMATION_MS : undefined;
    const frameMs = total === undefined ? Math.max(30, animation.delay ?? 100) : total / sequence.length;
    const tick = Math.floor(Math.max(0, elapsedMs) / frameMs);
    const entry = sequence[action === MonsterSpriteAction.Walk || action === MonsterSpriteAction.Idle
      ? tick % sequence.length : Math.min(tick, sequence.length - 1)];
    const frame = frames[typeof entry === 'number' ? entry : (entry?.[0] ?? 0)];
    if (!frame) return undefined;
    let rect = monsterFrameRects.get(frame);
    if (!rect) {
      rect = { ...spriteFrameRect(frame), sourceScale: frame[6] ?? 1 };
      monsterFrameRects.set(frame, rect);
    }
    return rect;
  }

  /** 依攻擊與受擊事件決定動作已經播放的時間。 */
  function monsterActionTime(monster: BattleMonsterState, action: MonsterSpriteAction, elapsedMs: number): number {
    return action === MonsterSpriteAction.Attack
      ? monster.bossAttackAnimMs ?? monster.rangedAttackAnimMs ?? monster.meleeAttackAnimMs ?? 0
      : action === MonsterSpriteAction.Hurt ? monster.hurtAnimMs ?? 0 : elapsedMs;
  }

  /** 選取怪物當前動作、方向及原始圖集影格。 */
  function monsterFrame(
    asset: SpriteAsset,
    monster: BattleMonsterState,
    elapsedMs: number,
    cameraYaw = 0,
    idle = false,
  ): MonsterSpriteFrame | undefined {
    const action = monsterAction(monster, idle);
    return monsterSpriteFrame(asset, action, monsterDirection(monster, cameraYaw),
      monsterActionTime(monster, action, elapsedMs));
  }

  /** 比對圖集座標、錨點、倍率與鏡像，避免重覆上傳相同的幾何資料。 */
  function sameSpriteFrame(previous: MonsterSpriteFrame | undefined, current: MonsterSpriteFrame): boolean {
    return previous?.x === current.x && previous.y === current.y
      && previous.w === current.w && previous.h === current.h
      && previous.originX === current.originX && previous.originY === current.originY
      && previous.mirrorX === current.mirrorX && previous.sourceScale === current.sourceScale;
  }

  /** 場景所有精靈共用同一圖集。一般外觀共用材質，受擊與特殊色調使用個別材質。 */
  interface MonsterAtlas {
    readonly texture: THREE.Texture;
    readonly normal: THREE.MeshBasicMaterial;
    readonly frames: Map<SpriteFrameRect, THREE.BufferGeometry>;
  }

  /** 怪物精靈的影格、地面錨點與個別呈現狀態。 */
  /** 保存可重用的怪物圖集、動作時鐘及化光中的地面座標。 */
  type MonsterBillboardView = {
    readonly billboard: SpriteBillboard;
    readonly material: THREE.MeshBasicMaterial;
    atlas?: MonsterAtlas;
    readonly flash: { value: number };
    readonly groundAnchor: THREE.Vector3;
    readonly baseTint: number;
    readonly aura?: NonNullable<ReturnType<typeof MonsterGroundAura.attach>>;
    animationElapsedMs?: number;
    asset?: SpriteAsset;
    frame?: MonsterSpriteFrame;
    readonly animation: InstanceType<typeof PaperdollAnimationClock>;
    direction: number;
    scale: number;
    deathFade?: { readonly startMs: number; readonly durationMs: number; poseDrawn: boolean };
  };

  /** 擷取死亡位置與階級來呈現化光。 */
  type MonsterDeath = Extract<BattleEvent, { type: 'monster_die' }>;

  /** 由場景提供位置、受擊與特效資料。批次繪製器的生命週期由場景持有。 */
  interface MonsterVisualDependencies {
    readonly spriteBatches: BattleSpriteBatches;
    readonly hitFeedback: BattleHitFeedback;
    groundHeight(x: number, y: number): number;
    cameraYaw(): number;
    hasFrozenMonsterArt(): boolean;
    recoilDistance(x: number, y: number, z: number, impact: MonsterImpactPose): number;
    playWalkSound(id: string): void;
  }

  /** 擁有怪物視覺、圖集與狀態圖示，並將顯示錨點交給其他畫面模組。 */
  class BattleMonsterVisuals {
    private monsterBillboards = new Map<number, MonsterBillboardView>();
    private readonly monsterBillboardOffset = new THREE.Vector3();
    private readonly monsterAtlases = new Map<SpriteAsset['image'], MonsterAtlas>();
    private readonly monsterAuraGeometry = new THREE.PlaneGeometry(2, 2);
    private readonly monsterStatusSprites = new Map<number, { id: string; sprite: THREE.Sprite }>();
    private readonly monsterStatusTextures = new Map<string, THREE.CanvasTexture>();
    private monsterAssets = new Map<string, SpriteAsset>();
    private readonly pendingMonsterAssets = new Map<string, Promise<SpriteAsset>>();
    private readonly nativeWalkSoundTicks = new Map<number, number>();
    private hasMonsterDeathFades = false;
    private disposed = false;

    /** 使用既有場景鏡頭與批次繪製器。 */
    constructor(
      private readonly scene: THREE.Scene,
      private readonly camera: THREE.PerspectiveCamera,
      private readonly manifest: AssetManifest,
      private readonly dependencies: MonsterVisualDependencies,
    ) {}

    /** 回報是否要持續繪製尚未完成的化光。 */
    get hasDeathFades(): boolean { return this.hasMonsterDeathFades; }

    /** 重播倒轉或切入劇情時清除化光。 */
    clearDeathFades(): void {
      for (const view of this.monsterBillboards.values()) view.deathFade = undefined;
    }

    /** 提供畫面上目標的唯讀定位來源，供浮字跟隨。 */
    readAnchor(id: number): THREE.Vector3 | undefined {
      return this.monsterBillboards.get(id)?.groundAnchor;
    }

    /** 提供目前可繪製血條的怪物錨點和圖像高度。 */
    readVisibleFrame(id: number): { anchor: THREE.Vector3; height: number } | undefined {
      const view = this.monsterBillboards.get(id);
      if (!view?.frame || !view.billboard.object3d.visible || view.deathFade) return undefined;
      return { anchor: view.groundAnchor, height: view.frame.h * view.frame.sourceScale * view.scale };
    }

    /** 預先載入當前怪物與關卡專用精靈，避免首次繪製等待網路。 */
    async prepareMonsters(state: BattleState): Promise<void> {
      const monsters = state.storyActor ? [...state.monsters, state.storyActor] : state.monsters;
      const sprites = new Set(monsters.map((monster) => monster.sprite));
      for (const sprite of stageArt(state.wave.stageId)?.bossEffectSprites ?? []) sprites.add(sprite);
      await Promise.allSettled([...sprites].map((sprite) => this.ensureMonsterAsset(sprite)));
    }

    /** 同一圖集共用正在進行的載入。場景清理後略過快取更新。 */
    async ensureMonsterAsset(spriteId: string): Promise<SpriteAsset | undefined> {
      const cached = this.monsterAssets.get(spriteId);
      if (cached) return cached;
      const pending = this.pendingMonsterAssets.get(spriteId);
      if (pending) return pending;
      const path = resolveManifestSpritePath(this.manifest, spriteId);
      if (!path) return undefined;
      const load = loadSpriteAsset(path).then((asset) => {
        if (!this.disposed) this.monsterAssets.set(spriteId, asset);
        return asset;
      }).finally(() => this.pendingMonsterAssets.delete(spriteId));
      this.pendingMonsterAssets.set(spriteId, load);
      return load;
    }

    /** 固定死亡座標並開始化光。頭目化光保留較長時間。 */
    beginMonsterDeathFade(death: MonsterDeath, deathFadeTimeMs: number): void {
      const view = this.monsterBillboards.get(death.monsterId);
      if (!view || !view.billboard.object3d.visible || view.deathFade) return;
      view.deathFade = { startMs: deathFadeTimeMs, durationMs: death.tier === MonsterTier.Normal ? 620 : 760, poseDrawn: false };
      view.groundAnchor.x = death.x;
      view.groundAnchor.z = death.y;
    }

    /** 回報死亡姿勢已畫出，或精靈已移除，例如啟用減少動態效果時。 */
    hasPresentedDefeat(id: number): boolean {
      const view = this.monsterBillboards.get(id);
      return !view?.billboard.object3d.visible || view.deathFade?.poseDrawn === true;
    }

    /** 依當幀地面錨點與受擊狀態更新精靈。共用材質仍由渲染器依深度排列。 */
    renderMonsters(state: BattleState, now: number, timestamp: number, reducedMotion: boolean, deathFadeTimeMs: number): void {
      const seen = new Set<number>();
      this.hasMonsterDeathFades = false;
      const actors = state.storyActor ? [...state.monsters, state.storyActor] : state.monsters;
      // 每張怪物精靈都是紙娃娃的第 0 層。同一影格只取一次相機方向。
      const back = this.camera.getWorldDirection(this.monsterBillboardOffset).negate();
      const facing = Math.atan2(back.x, back.z);
      const heightScale = 1 / Math.max(0.5, Math.hypot(back.x, back.z));
      back.multiplyScalar(28);
      for (const monster of actors) {
        let view = this.monsterBillboards.get(monster.id);
        if (view?.deathFade) continue;
        seen.add(monster.id);
        if (!view) {
          const billboard = new SpriteBillboard(document.createElement('canvas'));
          billboard.object3d.visible = false;
          const material = billboard.object3d.material as THREE.MeshBasicMaterial;
          // 一張平面的兩面不會互相遮住。雙面材質以一次繪製提交。
          material.forceSinglePass = true;
          view = {
            billboard, material, groundAnchor: new THREE.Vector3(), flash: monsterFlashUniform(material),
            baseTint: monsterBaseTint(monster),
            aura: MonsterGroundAura.attach(this.scene, this.monsterAuraGeometry, monster),
            animation: new PaperdollAnimationClock(), direction: 0, scale: 1,
          };
          this.monsterBillboards.set(monster.id, view);
          this.dependencies.spriteBatches.addMonster(billboard.object3d, view.flash);
        }
        const { billboard, flash, material } = view;
        const impact = this.dependencies.hitFeedback.pose(monster.id, timestamp, reducedMotion);
        if (!impact?.stopped || !view.frame) this.updateMonsterBillboard(view, monster, state, now, impact);
        const frosted = this.dependencies.hitFeedback.hasIceFrost(monster.id, timestamp);
        flash.value = impact?.flash ? 1 : frosted ? -1 : 0;
        const scale = monsterScale(monster);
        view.scale = scale;
        // 小頭目沿紅圈的預告時間升起，落地座標仍由模擬決定。
        const landing = state.firstRun?.landing;
        if (!reducedMotion && landing && state.firstRun?.bossId === monster.id && !impact?.stopped) {
          const t = Math.max(0, Math.min(1, 1 - (landing.at - state.wave.elapsedMs) / 1600));
          view.groundAnchor.x += (landing.x - view.groundAnchor.x) * t;
          view.groundAnchor.z += (landing.y - view.groundAnchor.z) * t;
          view.groundAnchor.y += Math.sin(t * Math.PI) * 165;
        }
        this.placeMonsterBillboard(view, facing, heightScale);
        const statusVisual = monsterStatusVisual(monster.statuses);
        const tint = monsterSpriteTint(view.baseTint, monster, statusVisual, flash.value !== 0);
        const opacity = monster.bossOpacity ?? 1;
        material.color.setHex(compositeMonsterTint(tint), THREE.LinearSRGBColorSpace);
        material.opacity = opacity;
        view.aura?.update(monster.x, monster.y, reducedMotion ? 0 : (view.animationElapsedMs ?? 0),
          billboard.object3d.visible ? opacity : 0, this.dependencies.groundHeight);
        billboard.object3d.material = (tint === 0xffffff && opacity === 1 && flash.value === 0 ? view.atlas?.normal : undefined) ?? material;

        if (statusVisual && (statusVisual.id !== 'freeze' || !this.dependencies.hasFrozenMonsterArt())) {
          let badge = this.monsterStatusSprites.get(monster.id);
          if (!badge || badge.id !== statusVisual.id) {
            if (badge) {
              this.scene.remove(badge.sprite);
              badge.sprite.material.dispose();
            }
            let tex = this.monsterStatusTextures.get(statusVisual.id);
            if (!tex) {
              const created = createMonsterStatusTexture(statusVisual);
              if (created) {
                this.monsterStatusTextures.set(statusVisual.id, created);
                tex = created;
              }
            }
            if (tex) {
              const sprite = new THREE.Sprite(
                new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }),
              );
              sprite.scale.set(22, 22, 1);
              sprite.renderOrder = 8;
              this.scene.add(sprite);
              badge = { id: statusVisual.id, sprite };
              this.monsterStatusSprites.set(monster.id, badge);
            }
          }
          if (badge) {
            const headOffset = Math.max(38, monster.radius * 2.2) * scale;
            badge.sprite.position.copy(billboard.object3d.position);
            badge.sprite.position.y += headOffset - 2;
          }
        } else {
          const existing = this.monsterStatusSprites.get(monster.id);
          if (existing) {
            this.scene.remove(existing.sprite);
            existing.sprite.material.dispose();
            this.monsterStatusSprites.delete(monster.id);
          }
        }
      }
      for (const [id, view] of this.monsterBillboards) {
        const { billboard, flash, material } = view;
        if (!seen.has(id)) {
          view.aura?.hide();
          // 共用圖集材質仍供其他怪物使用，化光只改這張精靈的個別材質。
          billboard.object3d.material = material;
          if (view.deathFade) {
            const { startMs, durationMs } = view.deathFade;
            const progress = (deathFadeTimeMs - startMs) / durationMs;
            if (progress < 1) {
              this.hasMonsterDeathFades = true;
              flash.value = Math.min(1.15, progress * 2.2);
              material.color.setHex(0xffffff);
              material.opacity = 1 - progress ** 1.4;
              this.paintDeathPose(view, deathFadeTimeMs - startMs);
              this.placeMonsterBillboard(view, facing, heightScale);
              continue;
            }
          } else if (this.dependencies.hitFeedback.retainsDefeated(id, timestamp, reducedMotion)) {
            flash.value = 1;
            this.placeMonsterBillboard(view, facing, heightScale);
            continue;
          }
          this.dependencies.spriteBatches.remove(billboard.object3d);
          billboard.dispose();
          view.aura?.dispose();
          this.monsterBillboards.delete(id);
          this.nativeWalkSoundTicks.delete(id);
        }
      }
      for (const [id, badge] of this.monsterStatusSprites) {
        if (!seen.has(id)) {
          this.scene.remove(badge.sprite);
          badge.sprite.material.dispose();
          this.monsterStatusSprites.delete(id);
        }
      }
    }

    /** 認定圖集的死亡姿勢已畫出，讓掉落跟上這隻怪物的動作。 */
    private paintDeathPose(view: MonsterBillboardView, elapsedMs: number): void {
      const fade = view.deathFade!;
      const asset = view.asset;
      const sequence = asset?.data.actions['die']?.dirs;
      const frames = sequence?.length ? sequence[view.direction % sequence.length] : undefined;
      if (!asset || !frames?.length) {
        fade.poseDrawn ||= elapsedMs > 0;
        return;
      }
      const frame = monsterSpriteFrame(asset, 'die', view.direction, elapsedMs);
      this.setMonsterFrame(view, frame);
      if (fade.poseDrawn || !frame) return;
      const authored = deathPoseIndexByImage[asset.data.image ?? ''];
      if (authored !== undefined) {
        const index = Math.min(authored, frames.length - 1);
        fade.poseDrawn = Math.floor(elapsedMs / (MONSTER_DEATH_ANIMATION_MS / frames.length)) >= index;
        return;
      }
      const first = monsterSpriteFrame(asset, 'die', view.direction, 0);
      fade.poseDrawn = !sameSpriteFrame(first, frame) || elapsedMs > 0 && view.material.opacity <= 0.85;
    }

    /** 怪物的圖集像素以原作比例放入世界。角色補償倍率只留在紙娃娃。 */
    private placeMonsterBillboard(view: MonsterBillboardView, facing: number, heightScale: number): void {
      const scale = view.scale * (view.frame?.sourceScale ?? 1) / BILLBOARD_SCALE;
      const mesh = view.billboard.object3d;
      mesh.scale.set(scale, heightScale * scale, scale);
      mesh.rotation.set(0, facing, 0);
      mesh.position.copy(view.groundAnchor).add(this.monsterBillboardOffset);
    }

    /** 以現有影格規則更新怪物精靈，圖集在更換角色素材時才重新綁定。 */
    private updateMonsterBillboard(
      view: MonsterBillboardView,
      monster: BattleMonsterState,
      state: BattleState,
      now: number,
      impact?: MonsterImpactPose,
    ): void {
      const { billboard } = view;
      const ground = this.dependencies.groundHeight(monster.x, monster.y);
      const lift = ground + 2 + (monster.bossElevation ?? 0);
      const offset = impact?.recoilPixels ? this.dependencies.recoilDistance(monster.x, lift, monster.y, impact) : 0;
      view.groundAnchor.set(
        monster.x + offset * (impact?.directionX ?? 0),
        lift,
        monster.y + offset * (impact?.directionY ?? 0),
      );
      const asset = this.monsterAssets.get(monster.sprite);
      if (!asset) {
        if (!this.pendingMonsterAssets.has(monster.sprite)) {
          void this.ensureMonsterAsset(monster.sprite).catch(() => undefined);
        }
        return;
      }
      const nativePyramid = this.manifest.sprites[monster.sprite]?.startsWith('sprites/pyramid/') ?? false;
      const idle = monster === state.storyActor && monster.vx === 0 && monster.vy === 0;
      const action = monsterAction(monster, idle);
      const elapsed = view.animation.elapsed(action, now);
      view.animationElapsedMs = elapsed;
      view.direction = monsterDirection(monster, this.dependencies.cameraYaw());
      const frame = monsterSpriteFrame(asset, action, view.direction, monsterActionTime(monster, action, elapsed));
      if (!frame) return;
      const assetChanged = view.asset !== asset;
      if (assetChanged) {
        view.atlas = this.monsterAtlas(asset.image, view.material);
        billboard.setTexture(asset.image, view.atlas.texture);
        view.asset = asset;
        view.frame = undefined;
      }
      this.setMonsterFrame(view, frame);
      billboard.object3d.visible = true;
      if (nativePyramid && action === MonsterSpriteAction.Walk && state.phase === BattlePhase.Running) {
        this.playNativeWalkFrame(asset, monster, elapsed);
      }
    }

    /** 只在影格更新時改寫精靈平面與貼圖座標。 */
    private setMonsterFrame(view: MonsterBillboardView, frame?: MonsterSpriteFrame): void {
      if (frame && !sameSpriteFrame(view.frame, frame)) {
        view.billboard.setFrame(frame, view.atlas?.frames);
        view.frame = frame;
      }
    }

    /** 為同一圖集配置一次 GPU 貼圖與一般材質，供同場景的怪物共用。 */
    private monsterAtlas(image: SpriteAsset['image'], source: THREE.MeshBasicMaterial): MonsterAtlas {
      let atlas = this.monsterAtlases.get(image);
      if (!atlas) {
        const texture = createSpriteAtlasTexture(image);
        // 原作以原始 RGB 取樣圖集，在輸出前不轉換色域。
        texture.colorSpace = THREE.NoColorSpace;
        const normal = source.clone();
        normal.map = texture;
        normal.color.setHex(0xffffff);
        normal.opacity = 1;
        monsterFlashUniform(normal);
        atlas = { texture, normal, frames: new Map() };
        this.monsterAtlases.set(image, atlas);
      }
      return atlas;
    }

    /** 原作精靈圖集會在走路動作的指定影格播放音效。 */
    private playNativeWalkFrame(asset: SpriteAsset, monster: BattleMonsterState, elapsedMs: number): void {
      const walk = asset.data.actions['walk'];
      const frames = walk?.dirs[0]?.length;
      if (!frames || !walk.sounds || monster.bossAttackAnimMs !== undefined || (monster.vx === 0 && monster.vy === 0)) return;
      const tick = Math.floor(elapsedMs / (MONSTER_WALK_ANIMATION_MS / frames));
      if (tick === this.nativeWalkSoundTicks.get(monster.id)) return;
      this.nativeWalkSoundTicks.set(monster.id, tick);
      const sound = walk.sounds[tick % frames];
      if (sound) this.dependencies.playWalkSound(sound);
    }

    /** 釋放怪物與圖集。尚未完成的載入不再更新此模組。 */
    dispose(): void {
      if (this.disposed) return;
      this.disposed = true;
      for (const { billboard, aura } of this.monsterBillboards.values()) {
        billboard.dispose();
        aura?.dispose();
      }
      this.monsterAuraGeometry.dispose();
      for (const { texture, normal, frames } of this.monsterAtlases.values()) {
        for (const geometry of frames.values()) geometry.dispose();
        normal.dispose();
        texture.dispose();
      }
      this.monsterAtlases.clear();
      for (const entry of this.monsterStatusSprites.values()) {
        this.scene.remove(entry.sprite);
        entry.sprite.material.dispose();
      }
      this.monsterStatusSprites.clear();
      for (const texture of this.monsterStatusTextures.values()) texture.dispose();
      this.monsterStatusTextures.clear();
    }
  }

  return { monsterScale, monsterStatusVisual, monsterBaseTint, monsterSpriteTint, monsterFrame, BattleMonsterVisuals };
}
