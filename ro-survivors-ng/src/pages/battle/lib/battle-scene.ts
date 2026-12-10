import { BattleFalconFlights } from './battle-falcon-flights';
import { getMonster, MonsterTier } from '@entities/monster';
import * as THREE from 'three';
import {
  BILLBOARD_SCALE,
  SpriteBillboard,
  TerrainRenderer,
  WorldRenderer,
  createSpriteAtlasTexture,
  paperdollFrameRect,
  placePaperdollBillboard,
  placeUprightBillboard,
  spriteFrameRect,
  type SpriteFrameRect,
  type WorldRendererOptions,
} from '@shared/lib/world-renderer';
import { applyOrbitWheelZoom, applyOrbitZoomFactor, orbitYawDrag, stepOrbitCamera, ORBIT_CAMERA } from '@shared/lib/orbit-camera';
import { getRarityByIndex } from '@entities/item';
import type { WalkGrid } from '@shared/lib/walk-grid';
import { JEWEL_COLOR_META } from '@entities/jewel';
import { DEFAULT_PREFERENCES, type PlayerPreferences } from '@entities/player-settings';
import {
  PAPERDOLL_CAST_CYCLE_MS,
  PAPERDOLL_WALK_CYCLE_MS,
  PaperdollAnimationClock,
  composePaperdollLayers,
  hasPaperdollCombatMotion,
  paperdollAnimationFrame,
  paperdollDirection,
  getSpriteFrameEntry,
  loadPaperdollEquipment,
  loadPaperdollBodyAndHead,
  loadSpriteAsset,
  resolveManifestIconUrl,
  resolveManifestItemIconUrl,
  resolveManifestMapUrl,
  resolveManifestSpritePath,
  selectEquipmentAttackAction,
  type AssetManifest,
  type PaperdollEquipmentAssets,
  type PaperdollEquipmentLook,
  type SpriteAsset,
} from '@shared/lib/assets';
import { MONSTER_ATTACK_ANIMATION_MS, MONSTER_HURT_ANIMATION_MS } from '../model/wave-spawner';
import { festivalRitualAreas } from '../model/festival-rare';
import { gemIconForValue } from '../model/loot-system';
import type { CastleCamera, CastleSceneFrame } from '../model/story/castle-elite-fight';
import { BattleDamageNumbers, type ProjectedDamageNumber } from './battle-damage-numbers';
import { BattleHitFeedback, criticalMonsterHitTier, isDirectMonsterHit, type MonsterImpactPose } from './battle-hit-feedback';
import { BattleHitSparks, monsterFlashUniform } from './battle-hit-sparks';
import { BattleSpriteBatches } from './battle-sprite-batches';
import { compositeMonsterTint, MonsterGroundAura } from './monster-ground-aura';
import { BattleCastBars } from './battle-cast-bars';
import { bossAttackLabelKey } from '../model/boss-attacks/label';
import { BattleCastVisuals } from './battle-cast-visuals';
import { BossWarningMaterial } from './boss-warning-material';
import { createRodProjectileTexture } from './rod-projectile';
import { BattleCosmeticPhysics, nearbyDropSource } from './battle-cosmetic-physics';
import { BattlePickupBeam } from './battle-pickup-beam';
import { CastleEliteFightView } from './castle-elite-fight-view';
import { KoboldDuelVisual } from './kobold-duel-visual';
import { PYRAMID_BOSS_IMPACT_SPRITE } from '../model/boss-attacks/pyramid-attacks';
import { MageSkillVisuals } from './mage-skill-visuals';
import { MapTorchVisuals } from './map-torch-visuals';
import { MoonBellVisual } from './moon-bell-visual';
import { MonsterHpOverlay, monsterHpStyle, type MonsterHpSample } from './monster-hp-overlay';
import { hasPlayerImpact, playerImpactPose } from './player-hit-feedback';
import type { CharacterLook } from '@entities/character';
import { formatTranslation, type Translator } from '@shared/lib/i18n';
import {
  BattlePhase,
  BattlePickupKind,
  type BattleAttackTelegraph,
  type BattleBossArea,
  type BattleBossTrace,
  type BattleBossTraceArea,
  type BattleBossAttackTelegraph,
  type BattleBossZone,
  type BattleEvent,
  type BattleMonsterState,
  type BattlePickupState,
  type BattlePlayerState,
  type BattleProjectileState,
  type BattleState,
  type BattleZoneState,
} from '../model/battle-state';

/** 傷害浮字顏色。 */
export function damageNumberColor(event: Extract<BattleEvent, { type: 'damage' | 'heal' }>): string {
  if (event.type === 'heal') return '#00ff00';
  if (event.isPlayerTarget) return '#ff0000';
  if (event.crit) return '#ffd24a';
  if (event.status === 'poison') return '#9d5cff';
  if (event.status === 'burn') return '#ff7a3c';
  if (event.status === 'bleed') return '#ff4d5e';
  return '#ffffff';
}

/** 怪物生成時已套用資料倍率及精英倍率。 */
export function monsterScale(monster: BattleMonsterState): number {
  return monster.scale ?? 1;
}

/** 擴充模式（E3）：怪物冰凍／睡眠／詛咒／沉默的場景辨識提示（頭頂標記與精靈著色）。 */
export interface MonsterStatusVisualSpec {
  readonly id: 'freeze' | 'sleep' | 'curse' | 'silence';
  readonly glyph: string;
  readonly bgColor: string;
  readonly borderColor: string;
  readonly tint: number;
}

/** 取得當前優先顯示的異常狀態標記。 */
export function monsterStatusVisual(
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
export function monsterBaseTint(monster: Pick<BattleMonsterState, 'defId' | 'elite'>): number {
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
export function monsterSpriteTint(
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

/** Boss 紅圈預警透明度（越接近結束越濃）。 */
export function telegraphOpacity(remainingMs: number, totalMs: number): number {
  if (totalMs <= 0) return 0;
  const ratio = Math.max(0, Math.min(1, remainingMs / totalMs));
  return 0.25 + 0.5 * (1 - ratio);
}

const CRITICAL_SHAKE_MS = 100;
const MAX_SHAKE_OFFSET = 10;
const CRITICAL_VIBRATION_MS = 18;
const VIBRATION_INTERVAL_MS = 150;

/** 取樣相機震動。可用呈現層的相位，無須讀取模擬亂數。 */
export function shakeOffset(
  elapsedMs: number,
  magnitude: number,
  seed = 0,
): { x: number; y: number } {
  if (magnitude <= 0) return { x: 0, y: 0 };
  const t = elapsedMs / 1000;
  return {
    x: Math.sin(t * 61 + seed * 17) * magnitude,
    y: Math.sin(t * 1.91 + seed) * magnitude,
  };
}

/** 怪物影格保留原始裁切範圍和圖集指定的世界縮放。 */
interface MonsterSpriteFrame extends SpriteFrameRect {
  readonly sourceScale: number;
}

/** 怪物活動精靈可播放的原作動作。 */
type MonsterSpriteAction = 'idle' | 'walk' | 'attack' | 'hurt' | 'die';

// 原始影格來自圖集。重用矩形也讓同一影格共用 GPU 幾何。
const monsterFrameRects = new WeakMap<readonly number[], MonsterSpriteFrame>();

// 原作 mJ 使用 wr 將不同圖集的動作調整成固定總時長。
const MONSTER_WALK_ANIMATION_MS = 700 / 1.3;
const MONSTER_DEATH_ANIMATION_MS = 700;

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
  const total = action === 'walk' ? MONSTER_WALK_ANIMATION_MS
    : action === 'attack' ? MONSTER_ATTACK_ANIMATION_MS
    : action === 'hurt' ? MONSTER_HURT_ANIMATION_MS
    : action === 'die' ? MONSTER_DEATH_ANIMATION_MS : undefined;
  const frameMs = total === undefined ? Math.max(30, animation.delay ?? 100) : total / sequence.length;
  const tick = Math.floor(Math.max(0, elapsedMs) / frameMs);
  const entry = sequence[action === 'walk' || action === 'idle'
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
  return action === 'attack'
    ? monster.bossAttackAnimMs ?? monster.rangedAttackAnimMs ?? monster.meleeAttackAnimMs ?? 0
    : action === 'hurt' ? monster.hurtAnimMs ?? 0 : elapsedMs;
}

/** 選取怪物當前動作、方向及原始圖集影格。 */
export function monsterFrame(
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

/** 由戰鬥玩家速度或面向向量求八方向索引（原作 pU 方向表：0=南、2=西、4=北、6=東）。 */
export function battlePlayerDirection(
  player: Pick<BattlePlayerState, 'vx' | 'vy' | 'facingX' | 'facingY' | 'moving'>,
  yaw = 0,
): number {
  const moves = player.moving && (player.vx !== 0 || player.vy !== 0);
  return paperdollDirection(moves ? player.vx : player.facingX, moves ? player.vy : player.facingY, yaw);
}

/** 依戰鬥狀態決定角色動作。個人服裝缺少動態影格時，維持走路或備戰。 */
export function battlePlayerAction(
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

function battleSpriteFrame(
  asset: SpriteAsset,
  action: string,
  direction: number,
  tick: number,
): SpriteFrameRect | undefined {
  const entry = getSpriteFrameEntry(asset.data, action, direction, tick);
  if (!entry) return undefined;
  const frame = asset.data.frames[entry[0]];
  return frame ? spriteFrameRect(frame) : undefined;
}

/** 戰鬥用角色外觀。獵鷹圖集可同時提供肩上與飛行影格。 */
export interface BattlePlayerAppearance {
  readonly body: SpriteAsset;
  readonly head?: SpriteAsset;
  readonly equipment?: PaperdollEquipmentAssets;
  readonly pet?: SpriteAsset;
  readonly falcon?: SpriteAsset;
}

export interface BattlePaperdollLoaders {
  readonly loadSprite: (path: string, palette?: number) => Promise<SpriteAsset>;
  readonly loadEquipment: (
    manifest: AssetManifest,
    look: PaperdollEquipmentLook,
  ) => Promise<PaperdollEquipmentAssets>;
}

/**
 * 依 manifest、角色外貌（含 cloth 染料、髮型與髮色）與紙娃娃裝備外觀載入戰鬥角色圖層素材。
 * 與廣場 PlazaScene.setPlayerLook 採用完全相同的調色盤與部件解析規則（對齊 bundle YV / Qs / Ta）。
 */
export async function loadBattlePaperdollAppearance(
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

type EffectMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

/** 讓貼地效果跨越隆起地形。繪製層低於怪物與角色精靈。 */
function showAboveTerrain(mesh: EffectMesh): void {
  mesh.renderOrder = 1;
  mesh.material.depthTest = false;
}

/** 為預警與爆發共用同一個地面範圍，包含環形安全缺口。 */
function bossAreaGeometry(area: BattleBossArea, circleOutline = false): THREE.BufferGeometry {
  switch (area.kind) {
    case 'ring':
      return new THREE.RingGeometry(area.innerRadius, area.radius, 48, 1,
        area.gap ? -area.gap.angle + area.gap.width / 2 : 0, Math.PI * 2 - (area.gap?.width ?? 0));
    case 'line':
      return new THREE.PlaneGeometry(area.radius, area.width);
    case 'cone':
      return new THREE.CircleGeometry(area.radius, 48, -area.halfAngle, 2 * area.halfAngle);
    case 'circle':
      return circleOutline
        ? new THREE.RingGeometry(area.radius * 0.9, area.radius, 48)
        : new THREE.CircleGeometry(area.radius, 48);
  }
}

const BOSS_AREA_FX = {
  wave: { color: 0x91deff, durationMs: 800 },
  wave_cone: { color: 0x91deff, durationMs: 700 },
  wave_cross: { color: 0x79d4ff, durationMs: 700 },
  wave_inner: { color: 0xa4e9ff, durationMs: 600 },
  deep_tide_wave: { color: 0x5abbdf, durationMs: 340, opacity: 0.16 },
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
  wood: { color: 0xa97a4f, durationMs: 420 },
  wood_line: { color: 0xa97a4f, durationMs: 960 },
  peach: { color: 0xf6ac92, durationMs: 420 },
  peach_line: { color: 0xf6ac92, durationMs: 800 },
  flour: { color: 0xf6edd3, durationMs: 420 },
  charge: { color: 0xece4bc, durationMs: 980 },
  venom: { color: 0x84ce44, durationMs: 420 },
  shaman: { color: 0xc47aff, durationMs: 520 },
  shaman_line: { color: 0xb675ee, durationMs: 660 },
  seismic: { color: 0xd8af80, durationMs: 420 },
  thunder: { color: 0x91d9ff, durationMs: 520 },
  rose: { color: 0xe8a052, durationMs: 520 },
  jade_line: { color: 0xbff5de, durationMs: 1020 },
  ink_burst: { color: 0x6a359e, durationMs: 460 },
  wash: { color: 0xc1efff, durationMs: 380 },
  arrows: { color: 0xd7b5a7, durationMs: 360 },
  guards: { color: 0xe2c290, durationMs: 420 },
} as const;

const BOSS_ZONE_COLORS: Readonly<Record<BattleBossZone['style'], number>> = {
  poison: 0x59e533,
  ink: 0x512e8c,
  vortex: 0x79d4ff,
  rose_vortex: 0xf598ad,
  fire: 0xff7328,
  web: 0xd8d6c5,
  mochi: 0xfaf5e6,
};

/** 原作 Beta 0.6.8。頭目火區透明度只由火區本身的時間控制。 */
export function bossZoneOpacity(zone: BattleBossZone, fxOpacity: number): number {
  const fire = zone.style === 'fire';
  const fadeIn = (zone.totalMs - zone.remainingMs) / (fire ? 150 : 200);
  const fadeOut = zone.remainingMs / (zone.totalMs * 0.15);
  return 0.55 * Math.min(1, fadeIn, fadeOut) * (fire ? 1 : fxOpacity);
}

const BOSS_TRACE_COLORS: Readonly<Record<BattleBossTrace['style'], number>> = {
  thunder: 0x79c7ff, spear: 0xeceef2, guards: 0xdebd90, net: 0xe8bc88,
  ink_sketch: 0x9b4bc4, ink_stroke: 0x4d1970, ink_seal: 0x9b4bc4,
  ink_frame: 0x321040, ink_clean: 0xe8d8bc, ink_water: 0x75ceff,
};


type EffectStyle = Pick<THREE.Material, 'opacity' | 'transparent' | 'depthWrite'> & {
  readonly expiresAtMs?: number;
  readonly fixedOpacity: boolean;
};
type BossFlightEvent = Extract<BattleEvent, { type: 'boss_bubble' | 'boss_ember' | 'boss_festival_projectile' }>;
/** 掉落物網格和各自的呈現時間，不影響拾取或物理。 */
type PickupVisual = {
  readonly billboard: SpriteBillboard;
  readonly shadow?: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  readonly glow?: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  readonly coin?: { readonly startMs: number; frame?: number };
};

/** 三種地上結晶都以原圖示的 75% 顯示。 */
const PICKUP_GEM_SCALE = 0.75;

/** 金幣以第 291 批顯示尺寸的一半繪製，所有旋轉影格共用倍率。 */
const PICKUP_COIN_SCALE = 1.25;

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
  readonly aura?: MonsterGroundAura;
  animationElapsedMs?: number;
  asset?: SpriteAsset;
  frame?: MonsterSpriteFrame;
  readonly animation: PaperdollAnimationClock;
  direction: number;
  scale: number;
  deathFade?: { readonly startMs: number; readonly durationMs: number };
};

/** 擷取死亡位置與階級來呈現化光。 */
type MonsterDeath = Extract<BattleEvent, { type: 'monster_die' }>;

// 選卡時約每 33 ms 繪製一次背景。容許 0.5 ms 的影格時間捨入誤差。
const PICKER_RENDER_INTERVAL_MS = 1000 / 30 - 0.5;
// 進場最長 460 毫秒。該期間降低已暫停場景的繪製頻率，讓卡面優先合成。
const PICKER_ENTRY_MS = 460;
const PICKER_ENTRY_RENDER_INTERVAL_MS = 1000 / 12 - 0.5;

/**
 * 戰鬥 3D 場景：地圖、玩家紙娃娃、怪物、投射物、區域、掉落、紅圈預警、
 * 傷害浮字與鏡頭跟隨／震動。只讀取 BattleState 與 drainEvents 的事件，不改變模擬狀態。
 */
export class BattleScene {
  private readonly world: WorldRenderer;
  private readonly spriteBatches: BattleSpriteBatches;
  private terrain: TerrainRenderer | null = null;
  private readonly playerAnimation = new PaperdollAnimationClock();
  private falconFlights?: BattleFalconFlights;
  private playerPose?: { action: string; until: number };
  private previousAttackMs = 0;
  private previousCastMs = 0;
  // 遮擋順序會隨方向改變。以部位保存貼圖，避免轉向時兩個圖層互相重傳圖集。
  private readonly playerLayers = new Map<string, SpriteBillboard>();
  private readonly petBillboard = new SpriteBillboard(document.createElement('canvas'));
  private appearance: BattlePlayerAppearance | null = null;
  private lookKey = '';
  private lookRevision = 0;
  private monsterBillboards = new Map<number, MonsterBillboardView>();
  private readonly monsterBillboardOffset = new THREE.Vector3();
  private readonly monsterAtlases = new Map<SpriteAsset['image'], MonsterAtlas>();
  private readonly monsterAuraGeometry = new THREE.PlaneGeometry(2, 2);
  /** 查詢地面特效所用的場景高度。 */
  private readonly groundHeightAt = (x: number, z: number): number => this.terrain?.heightAt(x, z) ?? 0;
  private readonly monsterStatusSprites = new Map<number, { id: string; sprite: THREE.Sprite }>();
  private readonly monsterStatusTextures = new Map<string, THREE.CanvasTexture>();
  private monsterAssets = new Map<string, SpriteAsset>();
  private readonly pendingMonsterAssets = new Map<string, Promise<SpriteAsset>>();
  private readonly nativeWalkSoundTicks = new Map<number, number>();
  playNativeMonsterSound?: (id: string) => void;
  private projectileMeshes = new Map<number, EffectMesh>();
  private zoneMeshes = new Map<number, EffectMesh>();
  private readonly fxLayer = new THREE.Group();
  private readonly hitFeedback = new BattleHitFeedback();
  private readonly hitSparks: BattleHitSparks;
  private cosmeticPhysics?: BattleCosmeticPhysics;
  private cosmeticPhysicsLoading = false;
  private lastWorldElapsedMs?: number;
  private deathFadeTimeMs = 0;
  private pickerCanSkipNextFrame = false;
  private pickerOpenedAtMs?: number;
  private hasMonsterDeathFades = false;
  private pendingVisibleFrameMs = 0;
  private readonly mageVisuals: MageSkillVisuals;
  private readonly mapTorches?: MapTorchVisuals;
  private readonly castBars: BattleCastBars;
  private readonly castVisuals: BattleCastVisuals;
  private rodTexture?: THREE.DataTexture;
  private readonly effects = new Map<EffectMesh, EffectStyle>();
  private screenShake = DEFAULT_PREFERENCES.screenShake;
  private shakeRemainingMs = 0;
  private shakeMagnitude = 0;
  private criticalScreenShake = DEFAULT_PREFERENCES.criticalScreenShake;
  private criticalVibration = DEFAULT_PREFERENCES.criticalVibration;
  private criticalShakeEnd = 0;
  private criticalShakeTier = 0;
  private criticalShakeSeed = 0;
  private readonly shakeRandomWord = new Uint32Array(1);
  private lastVibrationAt = -Infinity;
  private fxOpacity = DEFAULT_PREFERENCES.fxOpacity;
  private readonly pickupViews = new Map<number, PickupVisual>();
  private readonly pickupDisc = new THREE.CircleGeometry(1, 20);
  private readonly pickupShadow = new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.3, depthWrite: false });
  private readonly pickupTextures = new Map<string, { image: SpriteAsset['image']; frame: SpriteFrameRect }>();
  private readonly pickupTexturesReady: Promise<void>;
  private pickupCoinAtlas?: { readonly asset: SpriteAsset; readonly texture: THREE.Texture };
  private readonly pickupBeams = new Map<number, BattlePickupBeam>();
  private telegraphMeshes = new Map<number | string, EffectMesh>();
  private readonly koboldDuels = new Map<number, KoboldDuelVisual>();
  private readonly moonBells = new Map<number, MoonBellVisual>();
  private readonly bossFlights = new Map<EffectMesh, { event: BossFlightEvent; ageMs: number }>();
  private readonly rangedSprites = new Map<SpriteBillboard, { asset: SpriteAsset; ageMs: number; playbackRate: number }>();
  private readonly vendingViews = new Map<number, {
    billboard: SpriteBillboard;
    ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  }>();
  private vendingAsset?: SpriteAsset;
  private vendingAssetLoad?: Promise<void>;
  private readonly damageNumbers: BattleDamageNumbers;
  private multiCastRemainingMs = 0;
  private multiCastCount?: 3 | 4;
  private multiCastWidth = 0;
  private multiCastHeight = 0;
  /** 寵物發言泡泡（原作 JH.say 的 chat-bubble）。 */
  private speechSprites: Array<{
    sprite: THREE.Sprite;
    material: THREE.SpriteMaterial;
    ageMs: number;
    durationMs: number;
    fadeMs: number;
    lift: number;
    monsterId?: number;
  }> = [];
  /** 泡泡文字翻譯器（頁面可覆寫為目前語系）。 */
  translator: Translator = formatTranslation;
  private readonly storyMarkers: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>[] = [];
  private cameraYaw = 0;
  private targetYaw = 0;
  // 原作 `Vt.zoom` 由廣場沿用：大廳建構子 `ut.targetZoom=Math.max(ut.targetZoom,.3)`
  // （main @847491），戰鬥不會重置，所以正常流程進入戰鬥時 zoom = 0.3、距離 ZH(0.3) ≈ 1603。
  private cameraZoom = 0.3;
  private numberLiftScale = 1;
  private targetZoom = 0.3;
  private viewportWidth = 1280;
  private viewportHeight = 800;
  private readonly projVec = new THREE.Vector3();
  private readonly camFwd = new THREE.Vector3();
  private lastTime: number | null = null;
  private visualTimeMs?: number;
  private storyHurtUntil = 0;
  private playerCloakUntilMs = 0;
  private playerImpactAtMs = Number.NEGATIVE_INFINITY;
  private readonly reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  private castleView?: CastleEliteFightView;
  private activeThemeId: string | null = null;
  private disposed = false;
  private inkVignette?: HTMLDivElement;
  private readonly monsterHpOverlay?: MonsterHpOverlay;

  /** 建立戰鬥的世界與繪製資源。地圖可透過 ready 等待。 */
  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly manifest: AssetManifest,
    private readonly mapId: string,
    size = { width: 4096, height: 4096 },
    rendererOptions?: WorldRendererOptions,
    monsterHpCanvas?: HTMLCanvasElement,
    private readonly multiCastNotice?: HTMLElement,
  ) {
    this.world = new WorldRenderer(canvas, rendererOptions);
    this.spriteBatches = new BattleSpriteBatches(this.world.sceneRef);
    this.world.rendererRef.setTransparentSort?.(this.spriteBatches.sortTransparent);
    this.monsterHpOverlay = monsterHpCanvas && new MonsterHpOverlay(monsterHpCanvas);
    this.world.sceneRef.add(new THREE.AmbientLight(0xffffff, 0.85));
    const sun = new THREE.DirectionalLight(0xffffff, 0.6);
    sun.position.set(400, 800, 300);
    this.world.sceneRef.add(sun);
    this.world.sceneRef.add(this.fxLayer);
    this.hitSparks = new BattleHitSparks(this.world.sceneRef);
    this.damageNumbers = new BattleDamageNumbers(
      this.world.sceneRef, manifest, (x, y) => this.terrain?.heightAt(x, y) ?? 0,
      this.monsterHpOverlay?.available, this.spriteBatches,
    );
    this.castBars = new BattleCastBars(this.world.sceneRef);
    this.castVisuals = new BattleCastVisuals(this.world.sceneRef, manifest, (x, y) => this.terrain?.heightAt(x, y) ?? 0);
    this.mageVisuals = new MageSkillVisuals(
      this.fxLayer, manifest, (x, y) => this.terrain?.heightAt(x, y) ?? 0, this.world.cameraRef,
    );
    const mapUrl = resolveManifestMapUrl(manifest, mapId) ?? `maps/${mapId}/map.json`;
    const mapRoot = mapUrl.slice(0, mapUrl.lastIndexOf('/') + 1);
    this.terrain = new TerrainRenderer(this.world.sceneRef, { mapRoot, worldWidth: size.width, worldHeight: size.height });
    if (mapId === 'pyramid') {
      this.mapTorches = new MapTorchVisuals(this.fxLayer, manifest, (x, y) => this.terrain?.heightAt(x, y) ?? 0);
    }
    this.petBillboard.object3d.visible = false;
    this.world.sceneRef.add(this.petBillboard.object3d);
    this.pickupTexturesReady = this.loadGroundPickupTextures();
    void this.loadPickupCoin().catch(() => undefined);
  }

  /** 即時套用畫面與震動偏好。省略的暴擊開關沿用目前設定。 */
  applyDisplaySettings(
    preferences: Pick<PlayerPreferences, 'screenShake' | 'fxOpacity'> &
      Partial<Pick<PlayerPreferences,
        'damageNumbers' | 'straightNumbers' | 'fxQuality' | 'numberDisplay' | 'criticalScreenShake' | 'criticalVibration'>>,
  ): void {
    this.damageNumbers.applySettings(preferences);
    this.screenShake = preferences.screenShake;
    this.criticalScreenShake = preferences.criticalScreenShake ?? this.criticalScreenShake;
    this.criticalVibration = preferences.criticalVibration ?? this.criticalVibration;
    if (!this.screenShake || !this.criticalScreenShake) this.criticalShakeEnd = 0;
    if (!this.screenShake) {
      this.shakeRemainingMs = 0;
      this.shakeMagnitude = 0;
    }
    if (this.fxOpacity === preferences.fxOpacity) return;
    this.fxOpacity = preferences.fxOpacity;
    for (const [mesh, style] of this.effects) this.applyEffectOpacity(mesh, style);
  }

  /** 等待地圖、掉落物與首次命中的浮字素材就緒。 */
  get ready(): Promise<void> {
    return Promise.all([this.terrain?.ready, this.pickupTexturesReady, this.damageNumbers.ready]).then(() => undefined);
  }

  isWalkable(x: number, y: number): boolean {
    return this.terrain?.isWalkable(x, y) ?? false;
  }

  /** 切換無盡之塔多主題地形（對齊原作 Xz.setTheme -> world3d.setGroundTheme / setArenaTheme）。 */
  async setTerrainTheme(themeId: string): Promise<boolean> {
    if (!this.terrain || this.disposed) return false;
    this.activeThemeId = themeId;
    return this.terrain.setTheme(themeId);
  }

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
      marker.position.set(point.x, (this.terrain?.heightAt(point.x, point.y) ?? 0) + 3, point.y);
    }
    for (const marker of this.storyMarkers.slice(points.length)) marker.visible = false;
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

  prepareCastleEliteFight(): void {
    this.castleView ??= new CastleEliteFightView(
      this.world.sceneRef,
      this.manifest,
      (look, parts) => loadBattlePaperdollAppearance(this.manifest, look, parts),
      (x, y) => this.terrain?.heightAt(x, y) ?? 0,
    );
  }

  /** 依狀態與事件渲染場景。選卡時降低背景繪製頻率，仍立即呈現事件並累計化光時間。 */
  render(
    state: BattleState,
    events: readonly BattleEvent[],
    castle?: CastleSceneFrame,
    timing?: { readonly deltaMs: number; readonly speed: number; readonly visibleFrameMs?: number },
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
    const pickerInterval = pickerEntering && !this.hasMonsterDeathFades && !this.hitSparks.active
      ? PICKER_ENTRY_RENDER_INTERVAL_MS : PICKER_RENDER_INTERVAL_MS;
    if (pickerPaused && this.pickerCanSkipNextFrame && events.length === 0
      && this.pendingVisibleFrameMs < pickerInterval) return;
    // 事件當幀與下一幀都要繪製，讓新開始化光的怪物立即開始淡出。
    this.pickerCanSkipNextFrame = pickerPaused && events.length === 0;
    const visibleFrameMs = this.pendingVisibleFrameMs;
    this.pendingVisibleFrameMs = 0;
    const deltaMs = frameMs * (timing?.speed ?? 1);
    const dtSec = deltaMs / 1000;
    const now = (this.visualTimeMs ?? timestamp) + deltaMs;
    this.visualTimeMs = now;
    this.terrain?.update(frameMs / 1000);
    for (const [mesh, effect] of this.effects) {
      if (effect.expiresAtMs !== undefined && now >= effect.expiresAtMs) this.removeEffect(mesh);
    }

    this.renderInkVignette(state.monsters.some((monster) => monster.bossInkVision));
    const cinematicPlayer = castle?.player;
    const player = cinematicPlayer ? {
      ...state.player, ...cinematicPlayer, vx: 0, vy: 0, moving: false, attackAnimMs: 0, castAnimMs: 0,
    } : state.player;
    const ground = this.terrain?.heightAt(player.x, player.y) ?? 0;

    // 鏡頭：依原作 world3d.setView（Vt.zoom = 0.2、PE/QH/TE/ZH 與直向螢幕補償 CG = 0.75）跟隨玩家並套用震動。
    const reducedMotion = this.reducedMotion?.matches ?? false;
    const shake = this.sampleShake(events, timestamp, now, deltaMs, reducedMotion, hidden);
    if (castle?.camera) this.applyCastleCamera(castle.camera, shake);
    else this.applyBattleCamera(player.x, player.y, ground, shake.x, shake.y, frameMs / 1000);

    const themeId = state.endless?.themeId;
    if (themeId && themeId !== this.activeThemeId) {
      void this.setTerrainTheme(themeId).catch(() => undefined);
    }

    if (events.some((event) => event.type === 'fx' && event.fx === 'fx_high_orc_impact')) {
      this.storyHurtUntil = now + 300;
    }
    if (hasPlayerImpact(events)) this.playerImpactAtMs = now;
    const visibleState = cinematicPlayer ? {
      ...state, player, storyActor: undefined, monsters: [], pickups: [], projectiles: [], zones: [], vendingMachines: [],
    } : state;
    const hideCosmetics = reducedMotion || Boolean(cinematicPlayer);
    const physicsPaused = state.phase !== BattlePhase.Running || hidden;
    if (!hideCosmetics && !physicsPaused) this.loadCosmeticPhysics();
    const elapsedMs = state.wave?.elapsedMs ?? 0;
    const rewound = (this.lastWorldElapsedMs ?? 0) > elapsedMs;
    if (rewound) this.cosmeticPhysics?.clear();
    if (hideCosmetics || rewound) {
      for (const view of this.monsterBillboards.values()) view.deathFade = undefined;
    }
    // 選卡會停住戰鬥畫面上的其他特效。已死亡怪物仍依可見影格化光。
    if (!hidden && (state.phase === BattlePhase.Running || state.phase === BattlePhase.Picker)) {
      this.deathFadeTimeMs += visibleFrameMs;
    }
    this.lastWorldElapsedMs = elapsedMs;
    this.cosmeticPhysics?.step(frameMs / 1000, hideCosmetics, physicsPaused);
    const deaths = hideCosmetics || hidden ? [] : events.filter((event) => event.type === 'monster_die');
    for (const death of deaths) this.beginMonsterDeathFade(death);
    if (cinematicPlayer) this.hitFeedback.clear();
    const sparks = this.hitFeedback.consume(visibleState, cinematicPlayer ? [] : events, timestamp, reducedMotion);
    for (const spark of sparks) {
      this.hitSparks.add(spark, this.terrain?.heightAt(spark.x, spark.y) ?? 0, timestamp);
    }
    this.hitSparks.update(timestamp, this.fxOpacity);
    if (rewound) this.playerCloakUntilMs = 0;
    for (const event of events) {
      if (event.type === 'fx' && event.fx === 'fx_cloaking') {
        this.playerCloakUntilMs = elapsedMs + (event.durationMs ?? 0);
      }
    }
    if (rewound) this.falconFlights?.clear();
    if (rewound) this.damageNumbers.clearNumbers();
    this.renderPlayer(visibleState, ground, now, events, Boolean(cinematicPlayer));
    this.castBars.render(cinematicPlayer || player.dead ? [] : (player.skills ?? []),
      this.world.cameraRef, player.x, ground, player.y, deltaMs);
    this.renderMonsters(visibleState, now, timestamp, reducedMotion);
    this.mageVisuals.syncFrozenMonsters(visibleState.monsters, this.fxOpacity);
    this.mageVisuals.updatePlayerPoint(player);
    this.mageVisuals.syncSkillProjectiles(visibleState.projectiles, this.fxOpacity);
    this.renderProjectiles(visibleState);
    const skillVisualDt = visibleState.phase === BattlePhase.Running ? dtSec * 1000 : 0;
    if (cinematicPlayer || player.dead) this.castVisuals.clear();
    else this.castVisuals.render(player.skills ?? [], player.x, player.y, skillVisualDt, this.fxOpacity);
    this.mapTorches?.render(this.terrain?.firePoints ?? [], player, this.world.cameraRef, skillVisualDt, this.fxOpacity);
    this.mageVisuals.syncWalls(visibleState.zones, skillVisualDt, this.fxOpacity);
    this.mageVisuals.syncSightOrbs(visibleState.zones, this.fxOpacity);
    this.mageVisuals.syncSkillZones(visibleState.zones, this.fxOpacity);
    this.renderZones(visibleState);
    this.renderVending(visibleState);
    this.renderPickups(visibleState, deaths, now, reducedMotion);
    this.renderTelegraphs(visibleState);
    if (castle) this.prepareCastleEliteFight();
    this.renderEvents(events, visibleState, timestamp);
    this.castleView?.render(castle?.actors ?? [], this.world.cameraRef, this.fxOpacity, dtSec * 1000);
    this.updateBossFlights(deltaMs, state);
    this.updateRangedSprites(dtSec * 1000);
    this.mageVisuals.update(skillVisualDt, this.fxOpacity);

    const numberCamera = this.world.cameraRef;
    const focalLengthPx = this.viewportHeight / (2 * Math.tan(numberCamera.fov * Math.PI / 360));
    this.damageNumbers.update(deltaMs, reducedMotion, numberCamera.matrixWorld, elapsedMs,
      this.readDamageTarget, focalLengthPx, this.numberLiftScale);
    this.renderCombatOverlay(visibleState);
    if (cinematicPlayer || player.dead) this.multiCastRemainingMs = 0;
    this.renderMultiCastNotice(
      player, ground, state.phase === BattlePhase.Running ? frameMs : 0,
      cinematicPlayer || player.dead ? [] : events,
    );

    for (const speech of this.speechSprites) {
      speech.ageMs += dtSec * 1000;
      if (speech.monsterId !== undefined) {
        const boss = state.monsters.find((monster) => monster.id === speech.monsterId);
        if (boss) {
          const ground = this.terrain?.heightAt(boss.x, boss.y) ?? 0;
          speech.sprite.position.set(boss.x, ground + speech.lift + (boss.bossElevation ?? 0), boss.y);
        } else {
          speech.ageMs = speech.durationMs + speech.fadeMs;
        }
      } else {
        speech.sprite.position.z += 40 * dtSec;
      }
      const remaining = speech.durationMs + speech.fadeMs - speech.ageMs;
      speech.material.opacity = Math.max(0, Math.min(1, remaining / speech.fadeMs));
      if (remaining <= 0) {
        this.world.sceneRef.remove(speech.sprite);
        speech.material.map?.dispose();
        speech.material.dispose();
      }
    }
    this.speechSprites = this.speechSprites.filter((speech) => speech.durationMs + speech.fadeMs > speech.ageMs);

    this.spriteBatches.prepare(this.world.cameraRef);
    this.world.render();
  }

  resize(width: number, height: number): void {
    this.viewportWidth = Math.max(1, width);
    this.viewportHeight = Math.max(1, height);
    this.world.resize(this.viewportWidth, this.viewportHeight);
  }

  /** 螢幕像素 → 地面世界點（原作 world3d.pickGround：射線交 y=0 平面）。 */
  pickGround(screenX: number, screenY: number): { x: number; y: number } | null {
    if (this.disposed) return null;
    const cam = this.world.cameraRef;
    const ndcX = (screenX / Math.max(1, this.viewportWidth)) * 2 - 1;
    const ndcY = -(screenY / Math.max(1, this.viewportHeight)) * 2 + 1;
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), cam);
    const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hit = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(ground, hit)) return null;
    return { x: hit.x, y: hit.z };
  }

  /** 已載入的可行走格（委派 terrain，含 origin 偏移）。 */
  walkGrid(): WalkGrid | null {
    return this.terrain?.walkGrid() ?? null;
  }

  /**
   * 依原作 `placePlayerBar()` 將玩家腳下座標投影至螢幕像素與像素縮放比，
   * 供 HUD 顯示角色腳下綠色 HP 條（對齊 `scaleAt` / `project`）。
   */
  projectPlayerFeet(playerX: number, playerY: number): { x: number; y: number; scale: number } | null {
    const ground = this.terrain?.heightAt(playerX, playerY) ?? 0;
    const projected = this.projectHudAnchor(playerX, ground, playerY);
    if (!projected) return null;
    return {
      x: Math.round(projected.x),
      y: Math.round(projected.y + 8 * projected.scale),
      scale: Math.max(0.8, Math.min(2.2, projected.scale)),
    };
  }

  /** 將世界座標投影到 HUD。保留未限制的比例以計算血條偏移。 */
  private projectHudAnchor(
    x: number, ground: number, z: number, out?: ProjectedDamageNumber,
  ): ProjectedDamageNumber | null {
    const cam = this.world.cameraRef;
    cam.getWorldDirection(this.camFwd);
    const depth = this.projVec
      .set(x, ground, z)
      .sub(cam.position)
      .dot(this.camFwd);
    if (depth <= 1) return null;
    const pixelScale = this.viewportHeight / 2 / (Math.tan((cam.fov * Math.PI) / 360) * depth);
    if (pixelScale <= 0) return null;
    const ndc = this.projVec.set(x, ground, z).project(cam);
    if (ndc.z < -1 || ndc.z > 1) return null;
    const screenX = ((ndc.x + 1) / 2) * this.viewportWidth;
    const screenY = ((1 - ndc.y) / 2) * this.viewportHeight;
    if (!out) return { x: screenX, y: screenY, scale: pixelScale };
    out.x = screenX;
    out.y = screenY;
    out.scale = pixelScale;
    return out;
  }

  /** 對齊原作 `soul_linker` `setView`（`Vt.zoom = 0.2`、`PE`/`QH`/`TE`/`ZH`、`CG = 0.75`）。 */
  /** 目前鏡頭方位角，用於把移動方向轉成畫面方向。 */
  get yaw(): number {
    return this.cameraYaw;
  }

  /** 原作 zoomBy：log 倍率乘 1.1，夾在 0..1。 */
  zoomBy(logFactor: number): void {
    this.targetZoom = applyOrbitZoomFactor(this.targetZoom, Math.exp(logFactor));
  }

  /** 原作滾輪：zoomBy(Math.exp(-deltaY * 0.001))。 */
  wheelZoom(deltaY: number): void {
    this.targetZoom = applyOrbitWheelZoom(this.targetZoom, deltaY);
  }

  /** 一次性旋轉量（雙指，弧度）。 */
  rotateBy(delta: number): void {
    this.targetYaw += delta;
  }

  /** 右鍵拖曳：原作 targetYaw -= dx * 0.005。 */
  rotateDrag(dx: number): void {
    this.targetYaw = orbitYawDrag(this.targetYaw, dx);
  }

  /** 合併原有事件與暴擊震動。較小的暴擊脈衝不延長首領事件。 */
  private sampleShake(
    events: readonly BattleEvent[], timestamp: number, visualTime: number, deltaMs: number,
    reducedMotion: boolean, hidden: boolean,
  ): { x: number; y: number } {
    if (reducedMotion || hidden) {
      this.shakeRemainingMs = 0;
      this.shakeMagnitude = 0;
      this.criticalShakeEnd = 0;
      return { x: 0, y: 0 };
    }
    this.shakeRemainingMs = Math.max(0, this.shakeRemainingMs - deltaMs);
    if (this.shakeRemainingMs === 0) this.shakeMagnitude = 0;
    let criticalTier = 0;
    const criticalCamera = this.screenShake && this.criticalScreenShake;
    for (const event of events) {
      if (event.type === 'shake' && this.screenShake) {
        this.shakeRemainingMs = Math.max(this.shakeRemainingMs, event.durationMs);
        this.shakeMagnitude = Math.max(this.shakeMagnitude, event.magnitude);
      } else if (criticalCamera || this.criticalVibration) {
        criticalTier = Math.max(criticalTier, criticalMonsterHitTier(event));
      }
    }
    if (criticalTier > 0) {
      if (this.criticalVibration) this.vibrateCriticalHit(timestamp);
      if (criticalCamera) {
        if (timestamp >= this.criticalShakeEnd) {
          this.criticalShakeSeed = globalThis.crypto.getRandomValues(this.shakeRandomWord)[0]! / 2 ** 32;
          this.criticalShakeEnd = timestamp + CRITICAL_SHAKE_MS;
          this.criticalShakeTier = criticalTier;
        } else {
          this.criticalShakeTier = Math.max(this.criticalShakeTier, criticalTier);
        }
      }
    }
    const remaining = Math.max(0, this.criticalShakeEnd - timestamp) / CRITICAL_SHAKE_MS;
    const criticalMagnitude = (2 + 0.5 * Math.min(3, Math.max(0, this.criticalShakeTier - 1))) * remaining;
    const offset = criticalMagnitude > this.shakeMagnitude
      ? shakeOffset(timestamp, criticalMagnitude, this.criticalShakeSeed)
      : shakeOffset(visualTime, this.shakeMagnitude);
    const distance = Math.hypot(offset.x, offset.y);
    if (distance > MAX_SHAKE_OFFSET) {
      offset.x *= MAX_SHAKE_OFFSET / distance;
      offset.y *= MAX_SHAKE_OFFSET / distance;
    }
    return offset;
  }

  /** 以實際時間限制手機震動。瀏覽器沒有 API 或尚未收到手勢時直接略過。 */
  private vibrateCriticalHit(timestamp: number): void {
    const device = globalThis.navigator;
    if (timestamp - this.lastVibrationAt < VIBRATION_INTERVAL_MS || typeof device?.vibrate !== 'function'
      || device.userActivation?.hasBeenActive === false) return;
    this.lastVibrationAt = timestamp;
    device.vibrate(CRITICAL_VIBRATION_MS);
  }

  /** Q/E 與手把右搖桿：原作 targetYaw += s * dt * 1.3。 */
  rotateAxis(axis: number, dtSec: number): void {
    this.targetYaw += axis * dtSec * ORBIT_CAMERA.yawKeySpeed;
  }

  private applyBattleCamera(
    targetX: number,
    targetZ: number,
    groundY: number,
    shakeX: number,
    shakeY: number,
    dtSec: number,
  ): void {
    // 原作 XY：每幀以 1 - exp(-dt * 6) 趨近目標值。
    const smoothed = stepOrbitCamera(
      { yaw: this.cameraYaw, targetYaw: this.targetYaw, zoom: this.cameraZoom, targetZoom: this.targetZoom },
      dtSec,
    );
    this.cameraYaw = smoothed.yaw;
    this.cameraZoom = smoothed.zoom;
    const zoom = smoothed.zoom;
    const farDist = 1250;
    const nearDist = 300;
    const farPitch = (58 * Math.PI) / 180;
    const nearPitch = (14 * Math.PI) / 180;
    const fovMin = 10;
    const fovMax = 45;
    const pitch = farPitch + (nearPitch - farPitch) * Math.pow(zoom, 1.4);
    // 原作 spriteLift 取預定俯角。地形抬高鏡頭時仍使用同一換算。
    this.numberLiftScale = 1 / Math.max(0.5, Math.cos(pitch));
    const t = Math.min(1, zoom / 0.7);
    const fov = fovMin + (fovMax - fovMin) * t * t * (3 - 2 * t);
    const baseDist = farDist * Math.pow(nearDist / farDist, zoom);
    const width = this.viewportWidth;
    const height = this.viewportHeight;
    const portrait = height > width ? Math.pow(height / width, 0.75) : 1;
    const aspectScale = 1 + (portrait - 1) * (1 - zoom);
    const orbit =
      baseDist *
      (Math.tan((fovMax * Math.PI) / 360) / Math.tan((fov * Math.PI) / 360)) *
      aspectScale;
    const focusY = groundY + (0.4 + 0.9 * (1 - pitch / (Math.PI / 2))) * 60;
    const horizontal = Math.cos(pitch) * orbit;
    const eyeX = targetX + Math.sin(this.cameraYaw) * horizontal;
    const eyeZ = targetZ + Math.cos(this.cameraYaw) * horizontal;
    const minEyeY = (this.terrain?.heightAt(eyeX, eyeZ) ?? 0) + 40;
    const eyeY = Math.max(minEyeY, focusY + Math.sin(pitch) * orbit);

    const cam = this.world.cameraRef;
    cam.aspect = width / height;
    cam.fov = fov;
    cam.near = Math.max(4, (orbit - 1500) * 0.3);
    cam.far = 30000;
    cam.updateProjectionMatrix();
    cam.position.set(eyeX + shakeX, eyeY + shakeY, eyeZ);
    cam.up.set(0, 1, 0);
    cam.lookAt(targetX, focusY, targetZ);
    cam.updateMatrixWorld();
  }

  private applyCastleCamera(camera: CastleCamera, shake: { x: number; y: number }): void {
    const cam = this.world.cameraRef;
    const ground = this.terrain?.heightAt(camera.target.x, camera.target.y) ?? 0;
    cam.aspect = this.viewportWidth / this.viewportHeight;
    cam.fov = camera.fov;
    cam.near = 4;
    cam.far = 30000;
    cam.updateProjectionMatrix();
    cam.position.set(camera.eye.x + shake.x, ground + camera.height + shake.y, camera.eye.y);
    cam.up.set(0, 1, 0);
    cam.lookAt(camera.target.x, ground + 32, camera.target.y);
    cam.updateMatrixWorld();
    this.numberLiftScale = 1 / Math.max(0.5, cam.matrixWorld.elements[5]);
  }

  /** 回收場景網格與貼圖，允許呼叫端重複清理。 */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.castleView?.dispose();
    this.mageVisuals.dispose();
    this.mapTorches?.dispose();
    this.castBars.dispose();
    this.castVisuals.dispose();
    this.rodTexture?.dispose();
    this.hitFeedback.clear();
    this.hitSparks.dispose();
    this.spriteBatches.dispose();
    this.cosmeticPhysics?.clear();
    for (const marker of this.storyMarkers) {
      marker.removeFromParent();
      marker.geometry.dispose();
      marker.material.dispose();
    }
    for (const billboard of this.playerLayers.values()) billboard.dispose();
    this.petBillboard.dispose();
    this.falconFlights?.clear();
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
      this.world.sceneRef.remove(entry.sprite);
      entry.sprite.material.dispose();
    }
    this.monsterStatusSprites.clear();
    for (const texture of this.monsterStatusTextures.values()) texture.dispose();
    this.monsterStatusTextures.clear();
    for (const [id, view] of this.pickupViews) this.removePickupView(id, view);
    this.pickupCoinAtlas?.texture.dispose();
    this.pickupCoinAtlas = undefined;
    this.pickupDisc.dispose();
    this.pickupShadow.dispose();
    this.pickupTextures.clear();
    for (const beam of this.pickupBeams.values()) beam.dispose();
    this.pickupBeams.clear();
    for (const mesh of this.effects.keys()) this.removeEffect(mesh);
    this.fxLayer.removeFromParent();
    for (const bell of this.moonBells.values()) bell.dispose();
    this.moonBells.clear();
    for (const duel of this.koboldDuels.values()) duel.dispose();
    this.koboldDuels.clear();
    for (const mesh of this.telegraphMeshes.values()) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    for (const speech of this.speechSprites) {
      speech.material.map?.dispose();
      speech.material.dispose();
    }
    this.damageNumbers.dispose();
    if (this.multiCastNotice) this.multiCastNotice.hidden = true;
    for (const billboard of this.rangedSprites.keys()) billboard.dispose();
    this.rangedSprites.clear();
    for (const id of this.vendingViews.keys()) this.removeVending(id);
    this.terrain?.dispose();
    this.inkVignette?.remove();
    this.inkVignette = undefined;
    this.world.dispose();
  }

  /** 繪製角色與依模擬位置活動的寵物。 */
  private renderPlayer(
    state: BattleState, ground: number, now: number, events: readonly BattleEvent[] = [], cinematic = false,
  ): void {
    const appearance = this.appearance;
    if (!appearance) return;
    const player = state.player;
    const { body, head, equipment, pet, falcon } = appearance;
    const direction = battlePlayerDirection(player, this.cameraYaw);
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
    const reducedMotion = this.reducedMotion?.matches ?? false;
    const perched = !player.dead && !cinematic ? falcon : undefined;
    let layers = composePaperdollLayers(body, head, equipment, action, direction, tick,
      perched ? { asset: perched, elapsedMs: reducedMotion ? 0 : now } : undefined);
    if (perched && !reducedMotion) {
      this.falconFlights ??= new BattleFalconFlights(this.world.sceneRef, (x, y) => this.terrain?.heightAt(x, y) ?? 0);
      const shoulder = layers.find((layer) => layer.role === 'falcon');
      if (this.falconFlights.render(state, perched, events, shoulder, this.world.cameraRef, this.cameraYaw)) {
        layers = layers.filter((layer) => layer.role !== 'falcon');
      }
    } else {
      this.falconFlights?.clear();
    }
    const pose = playerImpactPose(
      now - this.playerImpactAtMs,
      player.dead || (this.reducedMotion?.matches ?? false),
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
        this.world.sceneRef.add(billboard.object3d);
        this.playerLayers.set(role, billboard);
      }
      billboard.object3d.renderOrder = 3 + i;
      billboard.object3d.name = role;
      billboard.setTexture(asset.image);
      billboard.setFrame(paperdollFrameRect(frameData, dx, dy));
      placePaperdollBillboard(billboard.object3d, this.world.cameraRef, player.x, ground, player.y, i);
      billboard.object3d.scale.x *= pose.scaleX;
      billboard.object3d.scale.y *= pose.scaleY;
      billboard.object3d.rotateZ(pose.roll);
      billboard.object3d.visible = true;
      const material = billboard.object3d.material as THREE.MeshBasicMaterial;
      material.color.setHex(pose.tint);
      material.opacity = opacity;
    }

    this.petBillboard.object3d.visible = false;
    const petPose = state.pet;
    if (pet && petPose && !player.dead) {
      const petAction = petPose.moving ? 'walk' : 'idle';
      const petDirection = paperdollDirection(petPose.facingX, petPose.facingY, this.cameraYaw);
      const petTick = paperdollAnimationFrame(pet.data, petAction, petDirection, now);
      const petFrame = battleSpriteFrame(pet, petAction, petDirection, petTick);
      if (petFrame) {
        const { x, y } = petPose;
        this.petBillboard.setTexture(pet.image);
        this.petBillboard.setFrame(petFrame);
        // 與怪物相同：先換影格再直立擺位，換影格會重設縮放。
        placeUprightBillboard(this.petBillboard.object3d, this.world.cameraRef, x,
          (this.terrain?.heightAt(x, y) ?? ground) + 2, y, 0);
        this.petBillboard.object3d.visible = true;
      }
    }
  }

  /** 預先載入當前怪物與關卡專用精靈，避免首次繪製等待網路。 */
  async prepareMonsters(state: BattleState): Promise<void> {
    const monsters = state.storyActor ? [...state.monsters, state.storyActor] : state.monsters;
    const sprites = new Set(monsters.map((monster) => monster.sprite));
    if (state.wave.stageId === 'pyramid') sprites.add(PYRAMID_BOSS_IMPACT_SPRITE);
    await Promise.allSettled([...sprites].map((sprite) => this.ensureMonsterAsset(sprite)));
  }

  private async ensureMonsterAsset(spriteId: string): Promise<SpriteAsset | undefined> {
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

  /** 初始化獨立的掉落物物理世界。場景銷毀後不再保留載入結果。 */
  private loadCosmeticPhysics(): void {
    if (this.cosmeticPhysicsLoading) return;
    this.cosmeticPhysicsLoading = true;
    void BattleCosmeticPhysics.create((x, y) => this.terrain?.heightAt(x, y) ?? 0)
      .then((physics) => {
        if (!this.disposed) this.cosmeticPhysics = physics;
      }).catch(() => undefined);
  }

  /** 固定死亡座標並開始化光。頭目化光保留較長時間。 */
  private beginMonsterDeathFade(death: MonsterDeath): void {
    const view = this.monsterBillboards.get(death.monsterId);
    if (!view || !view.billboard.object3d.visible || view.deathFade) return;
    view.deathFade = { startMs: this.deathFadeTimeMs, durationMs: death.tier === MonsterTier.Normal ? 620 : 760 };
    view.groundAnchor.x = death.x;
    view.groundAnchor.z = death.y;
  }

  /** 依當幀地面錨點與受擊狀態更新精靈。共用材質仍由渲染器依深度排列。 */
  private renderMonsters(state: BattleState, now: number, timestamp: number, reducedMotion: boolean): void {
    const seen = new Set<number>();
    this.hasMonsterDeathFades = false;
    const actors = state.storyActor ? [...state.monsters, state.storyActor] : state.monsters;
    // 每張怪物精靈都是紙娃娃的第 0 層。同一影格只取一次相機方向。
    const back = this.world.cameraRef.getWorldDirection(this.monsterBillboardOffset).negate();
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
          aura: MonsterGroundAura.attach(this.world.sceneRef, this.monsterAuraGeometry, monster),
          animation: new PaperdollAnimationClock(), direction: 0, scale: 1,
        };
        this.monsterBillboards.set(monster.id, view);
        this.spriteBatches.addMonster(billboard.object3d, view.flash);
      }
      const { billboard, flash, material } = view;
      const impact = this.hitFeedback.pose(monster.id, timestamp, reducedMotion);
      if (!impact?.stopped || !view.frame) this.updateMonsterBillboard(view, monster, state, now, impact);
      flash.value = impact?.flash ? 1 : 0;
      const scale = monsterScale(monster);
      view.scale = scale;
      this.placeMonsterBillboard(view, facing, heightScale);
      const statusVisual = monsterStatusVisual(monster.statuses);
      const tint = monsterSpriteTint(view.baseTint, monster, statusVisual, flash.value > 0);
      const opacity = monster.bossOpacity ?? 1;
      material.color.setHex(compositeMonsterTint(tint), THREE.LinearSRGBColorSpace);
      material.opacity = opacity;
      view.aura?.update(monster.x, monster.y, reducedMotion ? 0 : (view.animationElapsedMs ?? 0),
        billboard.object3d.visible ? opacity : 0, this.groundHeightAt);
      billboard.object3d.material = (tint === 0xffffff && opacity === 1 && flash.value === 0 ? view.atlas?.normal : undefined) ?? material;

      if (statusVisual && (statusVisual.id !== 'freeze' || !this.mageVisuals.hasFrozenMonsterArt())) {
        let badge = this.monsterStatusSprites.get(monster.id);
        if (!badge || badge.id !== statusVisual.id) {
          if (badge) {
            this.world.sceneRef.remove(badge.sprite);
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
            this.world.sceneRef.add(sprite);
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
          this.world.sceneRef.remove(existing.sprite);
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
          const progress = (this.deathFadeTimeMs - startMs) / durationMs;
          if (progress < 1) {
            this.hasMonsterDeathFades = true;
            flash.value = Math.min(1.15, progress * 2.2);
            material.color.setHex(0xffffff);
            material.opacity = 1 - progress ** 1.4;
            if (view.asset?.data.actions['die']) {
              this.setMonsterFrame(view, monsterSpriteFrame(
                view.asset, 'die', view.direction, this.deathFadeTimeMs - startMs,
              ));
            }
            this.placeMonsterBillboard(view, facing, heightScale);
            continue;
          }
        } else if (this.hitFeedback.retainsDefeated(id, timestamp, reducedMotion)) {
          flash.value = 1;
          this.placeMonsterBillboard(view, facing, heightScale);
          continue;
        }
        this.spriteBatches.remove(billboard.object3d);
        billboard.dispose();
        view.aura?.dispose();
        this.monsterBillboards.delete(id);
        this.nativeWalkSoundTicks.delete(id);
      }
    }
    for (const [id, badge] of this.monsterStatusSprites) {
      if (!seen.has(id)) {
        this.world.sceneRef.remove(badge.sprite);
        badge.sprite.material.dispose();
        this.monsterStatusSprites.delete(id);
      }
    }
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
    const ground = this.terrain?.heightAt(monster.x, monster.y) ?? 0;
    const lift = ground + 2 + (monster.bossElevation ?? 0);
    const offset = impact?.recoilPixels ? this.monsterRecoilDistance(monster.x, lift, monster.y, impact) : 0;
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
    view.direction = monsterDirection(monster, this.cameraYaw);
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
    if (nativePyramid && action === 'walk' && state.phase === BattlePhase.Running) {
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

  /** 回傳目前畫面上的目標錨點，供累計浮字跟隨。 */
  private readonly readDamageTarget = (id: number) => this.monsterBillboards.get(id)?.groundAnchor;

  /** 投影到戰鬥疊層。累計浮字提供自己的投影緩衝區。 */
  private readonly projectCombatNumber = (x: number, y: number, z: number, out?: ProjectedDamageNumber) =>
    this.projectHudAnchor(x, y, z, out);

  /** 繪製在血條與攻擊特效上方的暴擊和累計浮字。 */
  private readonly drawCombatNumbers = (ctx: CanvasRenderingContext2D): void => {
    this.damageNumbers.drawCritical(ctx, this.viewportWidth, this.viewportHeight, this.projectCombatNumber);
    this.damageNumbers.drawTotals(ctx, this.projectCombatNumber, this.viewportWidth, this.viewportHeight);
  };

  /** 將怪物頭頂血條、暴擊與累計傷害依序畫在場景上方。 */
  private renderCombatOverlay(state: BattleState): void {
    if (!this.monsterHpOverlay) return;
    const samples: MonsterHpSample[] = [];
    for (const monster of state.monsters) {
      const style = monsterHpStyle(monster);
      if (!style) continue;
      const view = this.monsterBillboards.get(monster.id);
      if (!view?.frame || !view.billboard.object3d.visible || view.deathFade) continue;
      const { x, z } = view.groundAnchor;
      const anchor = this.projectHudAnchor(x, this.terrain?.heightAt(x, z) ?? 0, z);
      samples.push({ monster, anchor, style, height: view.frame.h * view.frame.sourceScale * view.scale });
    }
    this.monsterHpOverlay.render(
      this.viewportWidth, this.viewportHeight, this.canvas.width, this.canvas.height, samples,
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
      (end.x - sx) * this.viewportWidth / 2,
      (end.y - sy) * this.viewportHeight / 2,
    );
    return pixelsPerUnit > 0.001 ? impact.recoilPixels / pixelsPerUnit : 0;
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
    if (sound) this.playNativeMonsterSound?.(sound);
  }

  /** 在專用模型缺席時，繪製投射物的共用外觀並回收已消失的網格。 */
  private renderProjectiles(state: BattleState): void {
    const seen = new Set<number>();
    for (const projectile of state.projectiles) {
      if (this.mageVisuals.hasSkillProjectile(projectile.id)) continue;
      seen.add(projectile.id);
      const rod = projectile.skillId === 'atk_rod' && projectile.owner === 'player';
      let mesh = this.projectileMeshes.get(projectile.id);
      if (!mesh) {
        const geometry = rod ? new THREE.PlaneGeometry(12, 12) : new THREE.SphereGeometry(6, 8, 8);
        const material = rod
          ? new THREE.MeshBasicMaterial({
            map: this.rodTexture ??= createRodProjectileTexture(),
            transparent: true, depthWrite: false, depthTest: false,
            blending: THREE.AdditiveBlending, toneMapped: false,
          })
          : new THREE.MeshBasicMaterial({ color: 0xffdd88 });
        mesh = new THREE.Mesh(geometry, material);
        if (rod) {
          mesh.name = 'rod-projectile';
          mesh.renderOrder = 12;
        }
        this.projectileMeshes.set(projectile.id, mesh);
        this.addEffect(mesh);
      }
      if (rod) {
        const camera = this.world.cameraRef;
        camera.getWorldDirection(this.camFwd);
        const tilt = Math.max(0.5, Math.hypot(this.camFwd.x, this.camFwd.z));
        const ground = this.terrain?.heightAt(projectile.x, projectile.y) ?? 0;
        mesh.position.set(projectile.x, ground + 35 / tilt, projectile.y);
        mesh.quaternion.copy(camera.quaternion);
      } else {
        mesh.position.set(projectile.x, 0, projectile.y);
      }
    }
    for (const [id, mesh] of this.projectileMeshes) {
      if (!seen.has(id)) {
        this.removeEffect(mesh);
        this.projectileMeshes.delete(id);
      }
    }
  }

  /** 當技能沒有專用精靈或特效時，繪製區域的地面圓圈。 */
  private renderZones(state: BattleState): void {
    const seen = new Set<number>();
    for (const zone of state.zones) {
      if (this.mageVisuals.hasWall(zone.id) || this.mageVisuals.hasSightOrb(zone.id)
        || this.mageVisuals.hasSkillZone(zone.id)) continue;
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
        this.addEffect(mesh);
      }
      const ground = this.terrain?.heightAt(zone.x, zone.y) ?? 0;
      mesh.position.set(zone.x, ground + 0.5, zone.y);
    }
    for (const [id, mesh] of this.zoneMeshes) {
      if (!seen.has(id)) {
        this.removeEffect(mesh);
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

    this.vendingAssetLoad ??= this.ensureMonsterAsset('npc_vending').then((asset) => {
      this.vendingAsset = asset;
    }).catch(() => undefined);
    for (const machine of machines) {
      let view = this.vendingViews.get(machine.id);
      if (!view) {
        const billboard = new SpriteBillboard(document.createElement('canvas'));
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.94, 1, 48),
          new THREE.MeshBasicMaterial({
            color: machine.deity ? 0xff8ed8 : 0xffd26a, side: THREE.DoubleSide, transparent: true, depthWrite: false,
          }),
        );
        ring.rotation.x = -Math.PI / 2;
        this.fxLayer.add(billboard.object3d, ring);
        view = { billboard, ring };
        this.vendingViews.set(machine.id, view);
      }

      const { x, y, radius, ageMs, fallProgress, remainingMs } = machine;
      const ground = this.terrain?.heightAt(x, y) ?? 0;
      const asset = this.vendingAsset;
      const frame = asset && battleSpriteFrame(asset, 'idle', 0, 0);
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

  /** 繪製掉落物與品質光柱，並將收回或移除的物件一併釋放。 */
  private renderPickups(
    state: Pick<BattleState, 'pickups'>, deaths: readonly MonsterDeath[], now: number, reducedMotion: boolean,
  ): void {
    const seen = new Set<number>();
    for (const pickup of state.pickups) {
      seen.add(pickup.id);
      let view = this.pickupViews.get(pickup.id);
      if (!view) {
        view = this.createPickupView(pickup, now);
        this.pickupViews.set(pickup.id, view);
        const source = pickup.magnetizing || pickup.petCarried ? undefined : nearbyDropSource(pickup, deaths);
        if (source) this.cosmeticPhysics?.bouncePickup(pickup, source);
      }
      const { billboard, shadow, glow } = view;
      if (view.coin) this.updatePickupCoin(view, now, reducedMotion);
      const ground = this.terrain?.heightAt(pickup.x, pickup.y) ?? 0;
      const bob = now * 0.004 + pickup.id * 2.4;
      const lift = shadow ? 6 - (reducedMotion ? 0 : Math.sin(bob) * 3) : 8;
      const position = billboard.object3d.position;
      if (pickup.magnetizing || pickup.petCarried) this.cosmeticPhysics?.forgetPickup(pickup.id);
      if (pickup.petCarried) {
        position.set(pickup.x, ground + 38, pickup.y);
      } else if (this.cosmeticPhysics) {
        this.cosmeticPhysics.placePickup(pickup, ground, position);
        position.y += lift - 8;
      } else {
        position.set(pickup.x, ground + lift, pickup.y);
      }
      billboard.faceCamera(this.world.cameraRef);
      if (shadow) {
        shadow.visible = !pickup.petCarried;
        if (glow) glow.visible = !pickup.petCarried;
        const surface = this.terrain?.heightAt(position.x, position.z) ?? ground;
        shadow.position.set(position.x, surface + 0.5, position.z);
        if (glow) {
          glow.position.set(position.x, surface + 0.75, position.z);
          glow.material.opacity = 0.4 + (reducedMotion ? 0 : 0.3 * Math.sin(bob * 1.5));
        }
      }

      const beamColor = pickupBeamColor(pickup);
      if (beamColor !== null) {
        let beam = this.pickupBeams.get(pickup.id);
        if (!beam) {
          beam = new BattlePickupBeam(this.world.sceneRef, beamColor, now);
          this.pickupBeams.set(pickup.id, beam);
        }
        const surface = this.terrain?.heightAt(position.x, position.z) ?? ground;
        beam.render(position.x, surface, position.z, now, reducedMotion);
      }
    }
    for (const [id, view] of this.pickupViews) {
      if (!seen.has(id)) this.removePickupView(id, view);
    }
    for (const [id, beam] of this.pickupBeams) {
      if (!seen.has(id)) {
        beam.dispose();
        this.pickupBeams.delete(id);
      }
    }
  }

  /** 以掉落種類選擇圖集或圖示，並為金幣記錄圖集循環的起點。 */
  private createPickupView(pickup: BattlePickupState, now: number): PickupVisual {
    const billboard = new SpriteBillboard(document.createElement('canvas'));
    billboard.object3d.visible = false;
    this.world.sceneRef.add(billboard.object3d);
    if (pickup.kind === BattlePickupKind.Zeny) return { billboard, coin: { startMs: now } };
    if (pickup.kind !== BattlePickupKind.Gem && pickup.kind !== BattlePickupKind.Chest) {
      void this.applyPickupIcon(billboard, pickup).catch(() => undefined);
      return { billboard };
    }

    const key = pickup.kind === BattlePickupKind.Gem ? pickupIconKey(pickup) : 'chest_wood';
    const shadow = new THREE.Mesh(this.pickupDisc, this.pickupShadow);
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.set(9, 3.5, 1);
    this.world.sceneRef.add(shadow);
    let glow: PickupVisual['glow'];
    if (pickup.kind === BattlePickupKind.Chest) {
      glow = new THREE.Mesh(this.pickupDisc, new THREE.MeshBasicMaterial({
        color: 0xffc83c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      glow.rotation.x = -Math.PI / 2;
      glow.scale.set(18, 7, 1);
      this.world.sceneRef.add(glow);
    }
    const loadFrame = () => {
      const texture = this.pickupTextures.get(key);
      if (!texture || !billboard.object3d.parent) return;
      const { image, frame } = texture;
      billboard.setTexture(image);
      billboard.setFrame({ ...frame, originX: frame.w / 2, originY: frame.h * 0.8 });
      billboard.object3d.scale.setScalar(pickup.kind === BattlePickupKind.Chest ? 1.6 : PICKUP_GEM_SCALE);
      billboard.object3d.visible = true;
    };
    if (this.pickupTextures.has(key)) loadFrame();
    else void this.pickupTexturesReady.then(loadFrame);
    return { billboard, shadow, glow };
  }

  /** 載入場景共用的旋轉金幣圖集，讓所有地上金幣共用最近鄰貼圖。 */
  private async loadPickupCoin(): Promise<void> {
    const path = resolveManifestSpritePath(this.manifest, 'fx_coin');
    if (!path) return;
    const asset = await loadSpriteAsset(path);
    if (this.disposed) return;
    this.pickupCoinAtlas = { asset, texture: createSpriteAtlasTexture(asset.image) };
  }

  /** 以場景時間循環原作影格。減少動態效果時停在正面第一格。 */
  private updatePickupCoin({ billboard, coin }: PickupVisual, now: number, reducedMotion: boolean): void {
    const atlas = this.pickupCoinAtlas;
    if (!coin || !atlas) return;
    const tick = paperdollAnimationFrame(atlas.asset.data, 'a0', 0, reducedMotion ? 0 : now - coin.startMs);
    if (tick === coin.frame) return;
    const frame = battleSpriteFrame(atlas.asset, 'a0', 0, tick);
    if (!frame) return;
    billboard.setTexture(atlas.asset.image, atlas.texture);
    billboard.setFrame({ ...frame, originX: frame.w / 2, originY: frame.h * 0.8 });
    billboard.object3d.scale.setScalar(PICKUP_COIN_SCALE);
    billboard.object3d.visible = true;
    coin.frame = tick;
  }

  private removePickupView(id: number, { billboard, shadow, glow }: PickupVisual): void {
    this.world.sceneRef.remove(billboard.object3d);
    billboard.dispose();
    if (shadow) this.world.sceneRef.remove(shadow);
    if (glow) {
      this.world.sceneRef.remove(glow);
      glow.material.dispose();
    }
    this.pickupViews.delete(id);
    this.cosmeticPhysics?.forgetPickup(id);
  }

  /** 原作 gemTextures 與 hJ：三色圖示、木寶箱 a0 首格與影格錨點。 */
  private async loadGroundPickupTextures(): Promise<void> {
    const icons = ['gem_blue', 'gem_yellow', 'gem_red'].map(async (key) => {
      const url = resolveManifestIconUrl(this.manifest, key);
      if (!url) return;
      const image = await loadImage(url);
      if (!this.disposed) this.pickupTextures.set(key, {
        image, frame: { x: 0, y: 0, w: image.width, h: image.height, originX: 0, originY: 0 },
      });
    });
    const chestPath = resolveManifestSpritePath(this.manifest, 'chest_wood');
    const chest = async () => {
      if (!chestPath) return;
      const asset = await loadSpriteAsset(chestPath);
      const frame = battleSpriteFrame(asset, 'a0', 0, 0);
      if (frame && !this.disposed) this.pickupTextures.set('chest_wood', { image: asset.image, frame });
    };
    await Promise.allSettled([...icons, chest()]);
  }

  /** 載入採用單張圖示的掉落物。載入期間遭移除時略過更新。 */
  private async applyPickupIcon(billboard: SpriteBillboard, pickup: BattlePickupState): Promise<void> {
    let url: string | undefined;
    if (pickup.kind === BattlePickupKind.Jewel) {
      url = resolveManifestIconUrl(this.manifest, JEWEL_COLOR_META.g.icon) ?? undefined;
    } else if ((pickup.kind === BattlePickupKind.Gear || pickup.kind === BattlePickupKind.Egg) && pickup.itemId !== undefined) {
      url = resolveManifestItemIconUrl(this.manifest, pickup.itemId) ?? undefined;
    } else {
      const iconId = pickupIconKey(pickup);
      url = resolveManifestIconUrl(this.manifest, iconId) ?? this.manifest.icons[iconId];
    }
    if (!url) return;
    const icon = await loadImage(url);
    if (this.disposed || this.pickupViews.get(pickup.id)?.billboard !== billboard) return;
    billboard.setTexture(icon);
    billboard.setFrame({ x: 0, y: 0, w: icon.width, h: icon.height, originX: icon.width / 2, originY: icon.height / 2 });
    billboard.object3d.visible = true;
  }

  private renderTelegraphs(state: BattleState): void {
    const seen = new Set<number | string>();
    const activeBells = new Set<number>();
    const activeDuels = new Set<number>();
    const ritual = state.wave?.festivalRitual;
    if (ritual) {
      for (const [index, area] of festivalRitualAreas(ritual.elapsedMs).entries()) {
        const key = 'festival-ritual:' + index;
        seen.add(key);
        this.renderBossTrace(key, 'ink_stroke', { ...area, x: ritual.x + area.x, y: ritual.y + area.y });
      }
    }
    for (const monster of state.monsters) {
      const duel = monster.bossDuel;
      if (duel) {
        activeDuels.add(monster.id);
        let visual = this.koboldDuels.get(monster.id);
        if (!visual) {
          visual = new KoboldDuelVisual();
          this.koboldDuels.set(monster.id, visual);
          this.world.sceneRef.add(visual.root);
        }
        visual.update(duel, (x, y) => this.terrain?.heightAt(x, y) ?? 0);
      }
      if (monster.bossBanner) {
        const key = 'boss-banner:' + monster.id;
        seen.add(key);
        const banner = monster.bossBanner;
        const mesh = this.persistentBossMesh(key, () => new THREE.RingGeometry(banner.radius * 0.96, banner.radius, 64), 0xf7be49);
        this.placeBossArea(mesh, { kind: 'circle', ...banner }, 2);
        mesh.material.opacity = 0.55;
      }
      for (const trace of monster.bossTraces ?? []) {
        for (const [index, area] of trace.areas.entries()) {
          const key = 'boss-trace:' + trace.id + ':' + index;
          seen.add(key);
          this.renderBossTrace(key, trace.style, area, { terrainOverlay: true });
        }
      }
      for (const [index, blade] of (monster.bossBlades ?? []).entries()) {
        const key = 'boss-blade:' + monster.id + ':' + index;
        seen.add(key);
        const mesh = this.persistentBossMesh(key, () => new THREE.PlaneGeometry(88, 14), 0xeceef2);
        mesh.position.set(blade.x, (this.terrain?.heightAt(blade.x, blade.y) ?? 0) + (blade.elevation ?? 60), blade.y);
        mesh.scale.setScalar(blade.radius / 28);
        mesh.rotation.set(-Math.PI / 2, 0, blade.angle);
        mesh.material.opacity = 0.85;
      }
      if (monster.moonBell) {
        activeBells.add(monster.id);
        let visual = this.moonBells.get(monster.id);
        if (!visual) {
          visual = new MoonBellVisual();
          this.world.sceneRef.add(visual.root);
          this.moonBells.set(monster.id, visual);
        }
        const bell = monster.moonBell;
        visual.update(bell, this.terrain?.heightAt(bell.x, bell.y) ?? 0);
      }
      if (monster.telegraph) {
        seen.add(monster.id);
        this.renderTelegraph(monster.id, monster.telegraph);
      }
      for (const warning of monster.bossTelegraphs ?? []) {
        const key = `boss:${warning.id}`;
        seen.add(key);
        this.renderTelegraph(key, warning, warning);
      }
      for (const zone of monster.bossZones ?? []) {
        const key = `boss-zone:${zone.id}`;
        seen.add(key);
        this.renderBossZone(key, zone);
      }
      if ((monster.bossGuardMs ?? 0) > 0) {
        const key = `boss-guard:${monster.id}`;
        seen.add(key);
        this.renderBossGuard(key, monster);
      }
    }
    for (const [id, duel] of this.koboldDuels) {
      if (!activeDuels.has(id)) {
        duel.dispose();
        this.koboldDuels.delete(id);
      }
    }
    for (const [id, bell] of this.moonBells) {
      if (!activeBells.has(id)) {
        bell.dispose();
        this.moonBells.delete(id);
      }
    }
    for (const [id, mesh] of this.telegraphMeshes) {
      if (!seen.has(id)) {
        this.world.sceneRef.remove(mesh);
        mesh.geometry.dispose();
        mesh.material.dispose();
        this.telegraphMeshes.delete(id);
      }
    }
  }

  private renderInkVignette(active: boolean): void {
    if (active && !this.inkVignette && this.canvas.parentElement) {
      const vignette = document.createElement('div');
      vignette.setAttribute('aria-hidden', 'true');
      Object.assign(vignette.style, {
        position: 'fixed',
        inset: '0',
        pointerEvents: 'none',
        background: 'radial-gradient(ellipse, transparent 32%, rgba(20, 6, 30, 0.9) 80%)',
        transition: 'opacity 450ms',
      });
      this.canvas.after(vignette);
      this.inkVignette = vignette;
    }
    if (this.inkVignette) this.inkVignette.style.opacity = active ? '1' : '0';
  }

  /** 更新地面軌跡的形狀。頭目招式的軌跡可跨越地形。 */
  private renderBossTrace(
    key: string, style: BattleBossTrace['style'], area: BattleBossTraceArea,
    options?: { readonly terrainOverlay: true },
  ): void {
    const mesh = this.persistentBossMesh(key, () => {
      if (area.kind === 'line') return new THREE.PlaneGeometry(1, 1);
      if (area.kind === 'circle') return new THREE.CircleGeometry(1, 48);
      if (area.kind === 'ring') {
        const gap = area.gapWidth ?? 0;
        return new THREE.RingGeometry(0.9, 1, 64, 1, gap / 2, 2 * Math.PI - gap);
      }
      return bossAreaGeometry(area);
    }, BOSS_TRACE_COLORS[style]);
    if (options?.terrainOverlay) showAboveTerrain(mesh);
    this.placeBossArea(mesh, area, style === 'ink_clean' || style === 'ink_sketch' ? 3 : 2);
    if (area.kind === 'line') mesh.scale.set(area.radius, area.width, 1);
    if (area.kind === 'circle') mesh.scale.setScalar(area.radius);
    if (area.kind === 'ring') {
      mesh.scale.set(area.radius, area.radius, 1);
      mesh.rotation.z = -(area.gapAngle ?? 0);
      if (style === 'ink_frame') {
        const position = mesh.geometry.getAttribute('position');
        // RingGeometry 先儲存內環頂點，再儲存外環頂點。
        const ratio = area.innerRadius / area.radius;
        for (let i = 0; i <= 64; i++) {
          const angle = i / 64 * Math.PI * 2;
          position.setXY(i, Math.cos(angle) * ratio, Math.sin(angle) * ratio);
        }
        position.needsUpdate = true;
      }
    }
    mesh.material.opacity = style === 'ink_sketch' ? 0.24 : style === 'thunder' ? 0.52 : 0.4;
  }

  private persistentBossMesh(key: string, geometry: () => THREE.BufferGeometry, color: number): EffectMesh {
    let mesh = this.telegraphMeshes.get(key);
    if (!mesh) {
      mesh = new THREE.Mesh(geometry(), new THREE.MeshBasicMaterial({
        color, transparent: true, side: THREE.DoubleSide, depthWrite: false,
      }));
      this.world.sceneRef.add(mesh);
      this.telegraphMeshes.set(key, mesh);
    }
    return mesh;
  }

  /** 繪出頭目持續傷害區，並在斜坡上維持作用範圍可見。 */
  private renderBossZone(key: string, zone: BattleBossZone): void {
    const area = { ...zone, kind: 'circle' } as const;
    const isVortex = zone.style === 'vortex' || zone.style === 'rose_vortex';
    let mesh = this.telegraphMeshes.get(key);
    if (!mesh) {
      const geometry = isVortex
        ? new THREE.RingGeometry(zone.radius * 0.89, zone.radius, 64, 1, 0, Math.PI * 1.78)
        : bossAreaGeometry(area);
      mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
        color: BOSS_ZONE_COLORS[zone.style], transparent: true, side: THREE.DoubleSide, depthWrite: false,
      }));
      showAboveTerrain(mesh);
      this.telegraphMeshes.set(key, mesh);
      this.world.sceneRef.add(mesh);
    }
    this.placeBossArea(mesh, area, 2);
    if (isVortex) mesh.rotateZ((zone.totalMs - zone.remainingMs) * 0.003);
    mesh.material.opacity = bossZoneOpacity(zone, this.fxOpacity);
  }

  private renderBossGuard(key: string, monster: BattleMonsterState): void {
    const radius = monster.radius * 1.9;
    let mesh = this.telegraphMeshes.get(key);
    if (!mesh) {
      mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 20, 12), new THREE.MeshBasicMaterial({
        color: 0xffca45, transparent: true, depthWrite: false,
      }));
      this.telegraphMeshes.set(key, mesh);
      this.world.sceneRef.add(mesh);
    }
    const ground = this.terrain?.heightAt(monster.x, monster.y) ?? 0;
    mesh.position.set(monster.x, ground + radius * 0.55, monster.y);
    const hit = (monster.bossGuardHitMs ?? 0) / 220;
    mesh.material.opacity = (0.2 + 0.35 * hit) * this.fxOpacity;
  }

  /** 依剩餘時間更新預警。頭目預警使用地面繪製層。 */
  private renderTelegraph(id: number | string, warning: BattleAttackTelegraph, boss?: BattleBossAttackTelegraph): void {
    const area = boss ?? { kind: 'circle', x: warning.x, y: warning.y, radius: warning.radius };
    let mesh = this.telegraphMeshes.get(id);
    if (!mesh) {
      mesh = new THREE.Mesh(bossAreaGeometry(area, !boss), boss ? new BossWarningMaterial() : new THREE.MeshBasicMaterial({
        color: 0xff2222,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
      }));
      if (boss) showAboveTerrain(mesh);
      this.telegraphMeshes.set(id, mesh);
      this.world.sceneRef.add(mesh);
    }
    this.placeBossArea(mesh, area, boss ? 1.5 : 1);
    if (boss && mesh.material instanceof BossWarningMaterial) mesh.material.update(boss);
    else mesh.material.opacity = telegraphOpacity(warning.remainingMs, warning.totalMs);
  }

  private placeBossArea(mesh: EffectMesh, area: BattleBossArea, lift: number): void {
    const x = area.x + (area.kind === 'line' ? Math.cos(area.angle) * area.radius / 2 : 0);
    const y = area.y + (area.kind === 'line' ? Math.sin(area.angle) * area.radius / 2 : 0);
    mesh.rotation.set(-Math.PI / 2, 0, 'angle' in area ? -area.angle : 0);
    mesh.position.set(x, (this.terrain?.heightAt(x, y) ?? 0) + lift, y);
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
    const anchor = this.projectHudAnchor(player.x, ground + 112, player.y);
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

  /** 將本影格的事件分派至各戰鬥呈現層。 */
  private renderEvents(events: readonly BattleEvent[], state: BattleState, timestamp: number): void {
    for (const event of events) {
      if (event.type === 'damage' || event.type === 'heal') {
        if (isDirectMonsterHit(event)) this.mageVisuals.addImpact(event);
        this.damageNumbers.add(event, damageNumberColor(event), timestamp, state.wave?.elapsedMs ?? 0);
      } else if (event.type === 'damage_number_echo') {
        this.damageNumbers.addEcho(event.series, event.targetId, state.wave?.elapsedMs ?? 0);
      } else if (event.type === 'fx') {
        if (event.fx === 'fx_arrow_rain_circle' && event.durationMs) {
          this.castVisuals.addPersistent(event.x, event.y, event.radius, event.durationMs);
        }
        this.mageVisuals.add(event, state.player, this.appearance?.equipment?.cart);
        if (event.sprite) {
          void this.spawnRangedSprite(event.sprite, event.x, event.y, event.spriteOptions).catch(() => undefined);
        } else if (event.strKey) {
          this.spawnStrEffect(event.x, event.y, event.strKey, event.radius, event.terrainOverlay);
        }
      } else if (event.type === 'castle_str') {
        if (!this.castleView?.addStr(event)) this.spawnStrEffect(event.x, event.y, event.strKey, event.radius);
      } else if (event.type === 'castle_arrow') {
        this.castleView?.addArrow(event);
      } else if (event.type === 'speech') {
        this.spawnSpeechBubble(event.x, event.y, event.textKey, event.durationMs ?? 1600, event.fadeMs ?? 300);
      } else if (event.type === 'boss_cast') {
        const boss = state.monsters.find((monster) => monster.id === event.monsterId);
        if (boss) this.spawnSpeechBubble(boss.x, boss.y, bossAttackLabelKey(event.nameKey), 1400, 300, boss);
      } else if (event.type === 'boss_area_fx') {
        const { color, durationMs } = BOSS_AREA_FX[event.style];
        const opacity = event.style === 'deep_tide_wave' ? BOSS_AREA_FX.deep_tide_wave.opacity : 0.35;
        const mesh = new THREE.Mesh(bossAreaGeometry(event.area), new THREE.MeshBasicMaterial({
          color, opacity, transparent: true, side: THREE.DoubleSide, depthWrite: false,
        }));
        if (event.terrainOverlay) showAboveTerrain(mesh);
        this.placeBossArea(mesh, event.area, 2);
        this.addEffect(mesh, durationMs, event.style === 'blaze' || event.style === 'blaze_cone');
      } else if (event.type === 'boss_bubble' || event.type === 'boss_ember' || event.type === 'boss_festival_projectile') {
        const ember = event.type === 'boss_ember';
        const color = event.type === 'boss_festival_projectile'
          ? (event.style === 'peach' ? 0xf6ac92 : 0xfaf5e6)
          : ember ? (event.style === 'shaman' ? 0xb675ee : 0xff8a32) : 0x91deff;
        const geometry = new THREE.SphereGeometry(event.radius, 8, 6);
        const material = new THREE.MeshBasicMaterial({
          color, opacity: 'monsterId' in event ? 0.85 : 0.45, transparent: true, depthWrite: false,
        });
        const mesh = new THREE.Mesh(geometry, material);
        this.addEffect(mesh, undefined, ember);
        this.bossFlights.set(mesh, { event, ageMs: 0 });
      }
    }
  }

  /** 在地形上播放單次精靈動畫。既有投射物沿用原大小與播放速度。 */
  private async spawnRangedSprite(
    spriteId: string, x: number, y: number, options: Extract<BattleEvent, { type: 'fx' }>['spriteOptions'],
  ): Promise<void> {
    const asset = await this.ensureMonsterAsset(spriteId);
    if (!asset || this.disposed) return;
    const billboard = new SpriteBillboard(document.createElement('canvas'));
    const floor = this.terrain?.heightAt(x, y) ?? 0;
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

  private updateBossFlights(dtMs: number, state: BattleState): void {
    for (const [mesh, flight] of this.bossFlights) {
      const { event } = flight;
      flight.ageMs += dtMs;
      const progress = flight.ageMs / event.durationMs;
      const sourceGone = 'monsterId' in event && !state.monsters.some((monster) => monster.id === event.monsterId);
      if (progress >= 1 || sourceGone) {
        this.removeEffect(mesh);
        this.bossFlights.delete(mesh);
      } else {
        const x = event.x + (event.targetX - event.x) * progress;
        const y = event.y + (event.targetY - event.y) * progress;
        const lift = event.type === 'boss_ember'
          ? event.height * (1 - progress)
          : event.radius + 14 + Math.sin(Math.PI * progress) * ('height' in event ? event.height : event.radius);
        mesh.position.set(x, (this.terrain?.heightAt(x, y) ?? 0) + lift, y);
        if (event.type === 'boss_festival_projectile') mesh.rotation.z = flight.ageMs * event.spin;
      }
    }
  }

  /** 在戰鬥場景顯示目前語系的發言或頭目施法提示。 */
  private spawnSpeechBubble(
    x: number, y: number, textKey: string, durationMs: number, fadeMs: number, boss?: BattleMonsterState,
  ): void {
    const text = boss ? `${this.translator(boss.name)}: ${this.translator(textKey)}!!` : this.translator(textKey);
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) return;
    const font = '700 13px Nunito, Segoe UI, sans-serif';
    context.font = font;
    const width = Math.min(boss ? 300 : 190, Math.max(40, Math.ceil(context.measureText(text).width) + 18));
    const height = 26;
    canvas.width = width * 2;
    canvas.height = height * 2;
    const ctx2 = canvas.getContext('2d')!;
    ctx2.scale(2, 2);
    ctx2.font = font;
    ctx2.textAlign = 'center';
    ctx2.textBaseline = 'middle';
    ctx2.fillStyle = 'rgba(255,255,246,0.95)';
    ctx2.strokeStyle = '#c9b896';
    ctx2.lineWidth = 1.5;
    const r = 8;
    const cx = width / 2;
    const bubbleTop = 1;
    const bubbleBottom = height - 5;
    const cy = (bubbleTop + bubbleBottom) / 2;
    if (boss) {
      ctx2.lineWidth = 3;
      ctx2.strokeStyle = '#4a3c62';
      ctx2.strokeText(text, cx, cy, width - 6);
      ctx2.fillStyle = '#ffffff';
    } else {
      ctx2.beginPath();
      ctx2.moveTo(cx - r, bubbleTop);
      ctx2.arcTo(cx + r, bubbleTop, cx + r, bubbleBottom, r);
      ctx2.arcTo(cx + r, bubbleBottom, cx - r, bubbleBottom, r);
      ctx2.arcTo(cx - r, bubbleBottom, cx - r, bubbleTop, r);
      ctx2.arcTo(cx - r, bubbleTop, cx + r, bubbleTop, r);
      ctx2.fill();
      ctx2.stroke();
      ctx2.beginPath();
      ctx2.moveTo(cx - 5, bubbleBottom);
      ctx2.lineTo(cx + 5, bubbleBottom);
      ctx2.lineTo(cx, height);
      ctx2.closePath();
      ctx2.fill();
      ctx2.fillStyle = '#4a4a4a';
    }
    ctx2.fillText(text, cx, cy, width - 6);
    const texture = new THREE.CanvasTexture(canvas);
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
    const sprite = new THREE.Sprite(material);
    const ground = this.terrain?.heightAt(x, y) ?? 0;
    const lift = boss ? 100 : 62 + height / 2;
    sprite.position.set(x, ground + lift, y);
    sprite.scale.set(width * 0.6, height * 0.6, 1);
    this.world.sceneRef.add(sprite);
    this.speechSprites.push({ sprite, material, ageMs: 0, durationMs, fadeMs, lift, monsterId: boss?.id });
  }

  /** 在落點放置淡出的地面效果。怪物招式可使用預警的繪製層。 */
  private spawnStrEffect(x: number, y: number, strKey: string, radius: number, terrainOverlay?: true): void {
    void strKey;
    const geometry = new THREE.CircleGeometry(Math.max(8, radius), 24);
    const material = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false });
    const mesh = new THREE.Mesh(geometry, material);
    if (terrainOverlay) showAboveTerrain(mesh);
    mesh.rotation.x = -Math.PI / 2;
    const ground = this.terrain?.heightAt(x, y) ?? 0;
    mesh.position.set(x, ground + 2, y);
    this.addEffect(mesh, 400);
  }

  private addEffect(mesh: EffectMesh, lifetimeMs?: number, fixedOpacity = false): void {
    const { opacity, transparent, depthWrite } = mesh.material;
    const expiresAtMs = lifetimeMs === undefined ? undefined : (this.visualTimeMs ?? 0) + lifetimeMs;
    const style = { opacity, transparent, depthWrite, expiresAtMs, fixedOpacity };
    this.effects.set(mesh, style);
    this.applyEffectOpacity(mesh, style);
    this.fxLayer.add(mesh);
  }

  private applyEffectOpacity(mesh: EffectMesh, style: EffectStyle): void {
    const material = mesh.material;
    const opacity = style.fixedOpacity ? 1 : this.fxOpacity;
    material.opacity = style.opacity * opacity;
    material.depthWrite = style.depthWrite && opacity === 1;
    const transparent = style.transparent || opacity < 1;
    if (material.transparent !== transparent) {
      material.transparent = transparent;
      material.needsUpdate = true;
    }
  }

  private removeEffect(mesh: EffectMesh): void {
    const style = this.effects.get(mesh);
    if (!style) return;
    this.effects.delete(mesh);
    mesh.removeFromParent();
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
}

/** 原作 dropGem 依經驗值選擇寶石外觀。 */
export function pickupIconKey(pickup: Pick<BattlePickupState, 'kind' | 'value' | 'gemIcon'>): string {
  return pickup.kind === BattlePickupKind.Gem ? pickup.gemIcon ?? gemIconForValue(pickup.value) : pickup.kind;
}

/** 依原作 `dropPickup`（`@653115`）計算高價值掉落（寶石／裝備／卡片／寵物蛋／扭蛋球）之地面光柱色碼。 */
export function pickupBeamColor(pickup: Pick<BattlePickupState, 'kind' | 'quality'>): number | null {
  if (
    pickup.kind === BattlePickupKind.Jewel ||
    pickup.kind === BattlePickupKind.Gear ||
    pickup.kind === BattlePickupKind.Card ||
    pickup.kind === BattlePickupKind.Egg ||
    pickup.kind === BattlePickupKind.Ball
  ) {
    return getRarityByIndex(Math.max(0, pickup.quality ?? 0)).color;
  }
  return null;
}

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

async function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}
