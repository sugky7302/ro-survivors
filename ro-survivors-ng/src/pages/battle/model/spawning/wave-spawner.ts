/**
 * 怪物波次生成、精英／獸潮／頭目排程、Tier 3 修飾詞與怪物 AI 移動／分離／攻擊系統。
 * 對齊 bundle：`Co.spawn`、`Co.horde`、`Co.spawnEnemy`、`Co.updateEnemies`、`Sz`（Tier 3）。
 * 純 TypeScript，零 Angular / Three.js / DOM 依賴。
 */

import { countTier3Modifiers, scaleByTier3Modifiers, type DifficultyConfig } from '@entities/difficulty';
import { ELITE_MULTIPLIERS, getMonster, MonsterTier, type MonsterDef } from '@entities/monster';
import {
  getSpecialStageById,
  getStageById,
  listSpecialStageBosses,
  STAGES,
  type StageBossSpawn,
  type StageDefinition,
  type StageRamp,
  type StageTier,
  type StageWaveDefinition,
} from '@entities/stage';

import { bossAttackDefinitions, bossPhaseDefinitions } from '../bosses/catalog';
import { STORY_MAPS } from '../story/story-data';
import { THRONE_CENTER, THRONE_PERCH, THRONE_RADIUS } from '../bosses/goblin-throne';
import { FESTIVAL_RARE_BOSS, festivalRitualEvents, type FestivalRare } from './festival-rare';
import { connectedWalkablePoints, hasWalkableLine, nearestWalkablePoint, sweepGroundMotion } from '../nearest-walkable';
import type { MonsterChaseNavigation } from './monster-chase-navigation';
import {
  DEFAULT_ELITE_INTERVAL_SEC,
  DEFAULT_HORDE_INTERVAL_SEC,
  DEFAULT_HP_GROWTH_SEC,
  HORDE_ANNOUNCE_MS,
  HORDE_SPEED_MULT,
  MONSTER_MELEE_COOLDOWN_SEC,
  MOVE_SPEED_SCALE,
  MVP_TIMED_WINDOW_SEC,
  NON_ENDLESS_HP_FACTOR,
  PLAYER_COLLISION_RADIUS,
  SPAWN_WARMUP_MIN_RATIO,
  SPAWN_WARMUP_SEC,
  T3_BOSS_UP,
  T3_REVENGE,
  T3_TOTEM,
} from '../battle-constants';
import type {
  BattleAttackTelegraph,
  BattleEvent,
  BattleMapBounds,
  BattleMonsterState,
} from '../battle-state';
import {
  type MutableMonsterStatuses,
  createEmptyMonsterStatuses,
  toPublicMonsterStatuses,
} from '../combat/damage-pipeline';

/** 關卡解析後的戰鬥排程資料 */
export interface ResolvedStageScript {
  /** 1.4.0 難度基準與原有 HP、傷害滑桿相乘。 */
  readonly baseMobScale?: number;
  readonly stageId: string;
  readonly mapId: string;
  readonly spawnCell?: StageDefinition['spawnCell'];
  readonly stageTier: StageTier;
  readonly runLengthSec: number;
  readonly mvpTimeSec: number;
  readonly mobLevel?: number;
  readonly jobCap?: number;
  readonly jobExpMult?: number;
  readonly charExpMult: number;
  readonly gemExpMult: number;
  readonly isSeason: boolean;
  /** 新局套用原作的怪物縮放（`g.damage` 爬升、`mobHp`、`mobAtk`）；舊續玩與舊重播為 false。 */
  readonly monsterScalingRules?: boolean;
  /** 啟用逐關爬升、原作取整及最終頭目登場規則。 */
  readonly stageRampRules?: boolean;
  readonly ramp?: StageRamp;
  readonly hpGrowthSec?: number;
  readonly mobHpBy?: Readonly<Record<string, number>>;
  /** 關卡層級怪物血量倍率（原作 `script.mobHp`）。 */
  readonly mobHpMult?: number;
  /** 關卡層級怪物傷害倍率（原作 `script.mobAtk`）。 */
  readonly mobAtkMult?: number;
  /** 關卡層級額外傷害倍率（原作 `script.mobDmg`）。 */
  readonly mobDmgMult?: number;
  /** 時間爬升倍率（原作 `script.climb`）。 */
  readonly climb?: number;
  /** 血量時間爬升倍率（原作 `script.hpClimb`）。 */
  readonly hpClimb?: number;
  /** 沿用其他關卡難度曲線（原作 `script.mobCurve`）。 */
  readonly mobCurve?: { readonly like: string; readonly mult: number };
  readonly isArena: boolean;
  /** 本場特殊副本使用 1.4.0 的追加挑戰名單。 */
  readonly arenaChallengeRules?: true;
  readonly waves: readonly StageWaveDefinition[];
  readonly bosses: readonly (StageBossSpawn & { readonly t: number })[];
  readonly defaultPool: readonly string[];
  /**
   * 原作 `mixPool`：整關所有波次怪物池的聯集（僅普通怪物）。
   * 有值時一般生成與獸潮都從這裡抽，波次池提供血量、傷害與結晶經驗的基準。
   */
  readonly mixPool?: readonly string[];
  /** 各波次普通怪物的平均血量、傷害與經驗，供 `mixPool` 模式的縮放（原作 `waveRef`）。 */
  readonly waveRefs?: readonly { readonly hp: number; readonly damage: number; readonly exp: number }[];
  readonly eliteMonsterId?: string;
}

/** 場上可變怪物實體 */
export interface RuntimeMonster {
  readonly id: number;
  readonly defId: string;
  readonly def: MonsterDef;
  readonly tier: MonsterTier;
  readonly elite: boolean;
  readonly isT3Unit: boolean;
  /** 頭目 AI 施放冷卻倍率（原作 `BossBrain.haste`，節慶同組狂暴降為 `0.55`）。 */
  bossBrainHaste: number;
  bossPhase?: number;
  enraged: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  kx: number;
  ky: number;
  facingX: number;
  facingY?: number;
  readonly radius: number;
  readonly scale: number;
  hp: number;
  maxHp: number;
  baseDamage: number;
  damage: number;
  speedMult: number;
  readonly exp: number;
  readonly gemMult: number;
  hitFlashMs: number;
  attackCooldownMs: number;
  pyramidTotemPulseAtSec?: number;
  rangedAnimLeftMs?: number;
  meleeAnimLeftMs?: number;
  hurtAnimLeftMs?: number;
  hurtAnimReadyAtMs?: number;
  telegraph: MutableTelegraph | null;
  rangedImpact?: { readonly x: number; readonly y: number; readonly radius: number; remainingMs: number };
  readonly statuses: MutableMonsterStatuses;
  dead: boolean;
  /** 最終 MVP 登場後以無獎勵的消失流程移除。 */
  mvpClearAtSec?: number;
  /** 由 MVP 召喚的單位可留在清場後的戰鬥。 */
  mvpSummon?: true;
  bornAtSec: number;
  /** 召喚出這隻怪物的首領識別碼。 */
  summonerId?: number;
}

/** 判斷是否使用 T3 薩滿的頭目排程。 */
export function isShamanCaster(monster: RuntimeMonster): boolean {
  return monster.isT3Unit && monster.defId === 't3_caster';
}

/** 普通怪物只有在菁英波次生成時才使用魚人衝鋒。 */
export function isTideElite(monster: RuntimeMonster): boolean {
  return monster.elite && monster.defId === 'tide_merman';
}

export const T3_CASTER_INTERVAL_SEC = 120;

export interface MutableTelegraph {
  readonly kind: string;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  remainingMs: number;
  readonly totalMs: number;
  readonly fx: string;
  readonly isArrow: boolean;
  readonly arrowSpeed: number;
  readonly windupMs: number;
}

/** 進行中的排程流星（對齊 `Co.meteorRain`：0s 預警、0.5s 特效、1.15s 落地傷害）。 */
export interface PendingMeteor {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly overSecAtSpawn: number;
  elapsedMs: number;
  fxEmitted: boolean;
}

/** 原作流星雨常數（`main-B5fPZH1M.js` `Co.meteorRain` `@578960`）。 */
export const METEOR_FX_DELAY_SEC = 0.5;
export const METEOR_IMPACT_DELAY_SEC = 1.15;
export const METEOR_FX_DELAY_MS = 500;
export const METEOR_IMPACT_DELAY_MS = 1150;
export const METEOR_RADIUS = 112;

/** 原作同組頭目狂暴常數（`main-B5fPZH1M.js` `Co.killEnemy` `@636280`、`BossBrain.enrage` `@403887`、`JF` `@396258`）。 */
export const GROUP_BOSS_ENRAGE_SPEED_MULT = 1.2;
export const GROUP_BOSS_ENRAGE_DAMAGE_MULT = 1.25;
export const BOSS_BRAIN_ENRAGE_HASTE = 0.55;
export const BOSS_BRAIN_ENRAGE_GROUPS: ReadonlySet<string> = new Set(['festival']);

/** 波次生成器執行期狀態 */
export interface WaveSpawnerState {
  readonly script: ResolvedStageScript;
  spawnAcc: number;
  waveIndex: number;
  nextBossIndex: number;
  nextEliteAtSec: number;
  nextHordeAtSec: number;
  hordeRemainingMs: number;
  mvpEnrageAtSec: number | null;
  /** 有清場排程時才掃描待移除的怪物。 */
  mvpClearUntilSec?: number;
  mvpEnraged: boolean;
  meteorsOn: boolean;
  pendingMeteors: PendingMeteor[];
  t3TotemTimerSec: number;
  t3PulseTimerSec: number;
  t3CasterTimerSec: number;
  festivalRare?: FestivalRare;
  meteorAcc: number;
  connectedSpawnable?: BattleMapBounds['isWalkable'];
}

/**
 * 解析關卡及其職業經驗門檻。劇情關沿用所屬關卡的門檻。
 * 紀錄型入口須傳入原始規則旗標。由模擬器決定是否為新局套用追加挑戰名單。
 */
export function resolveStageScript(
  stageId: string, expandedContent = false, mixPoolRules = true, monsterScalingRules = true,
  stageRampRules = false, arenaChallengeRules = false, nativeEncounterRules = false,
): ResolvedStageScript {
  const stage = getStageById(stageId, expandedContent);
  const special = stage ? undefined : getSpecialStageById(stageId);
  const definition = stage ?? special;
  const scaling = stage ?? (stageRampRules ? special : undefined);
  const jobCap = stage?.jobCap ?? special?.jobCap
    ?? (special && STAGES.find((entry) => entry.story === stageId)?.jobCap);

  const mapId = stage?.map ?? special?.map ?? 'prontera';
  const stageTier: StageTier = stage?.tier ?? 1;
  const runLengthSec = stage?.runLength ?? special?.runLength ?? 900;
  const charExpMult = stage?.charExp ?? special?.charExp ?? 1;
  const gemExpMult = stage?.gemExp ?? special?.gemExp ?? 1;
  const isSeason = Boolean(stage?.season ?? special?.season);
  const isArena = stageId === 'mvp_arena' || Boolean((special as { readonly arena?: boolean } | undefined)?.arena);
  const useArenaChallenges = arenaChallengeRules && stageId === 'mvp_arena';

  const rawMonsters = stage?.monsters ?? special?.monsters ?? ['poring', 'lunatic', 'fabre'];
  const defaultPool = rawMonsters.length > 0 ? rawMonsters : ['poring'];

  // 1.4 的原作遭遇：迷宮與獸人村改抽原生物種組合。舊續玩與重播沒有旗標時維持既有波次。
  const nativeWaves = nativeEncounterRules ? stage?.nativeWaves : undefined;
  const waves: readonly StageWaveDefinition[] =
    (nativeWaves && nativeWaves.length > 0 ? nativeWaves
      : stage?.waves && stage.waves.length > 0 ? stage.waves : special?.waves) ?? [
      { from: 0, to: runLengthSec, pool: defaultPool, perSecond: 1.5, maxAlive: 50 },
    ];

  // 原作 `Co`：非故事、非無盡且有多個波次時，整關怪物池取聯集，
  // 一般生成與獸潮都從聯集抽；波次池提供血量、傷害與結晶經驗基準。
  const isStoryStage = Boolean(stage?.story) || stageId in STORY_MAPS;
  const mixPoolActive = mixPoolRules && !isStoryStage && stageId !== 'endless' && waves.length > 1;
  const mixPool = mixPoolActive
    ? [...new Set(waves.flatMap((wave) => wave.pool))]
      .filter((id) => getMonster(id)?.tier === MonsterTier.Normal)
    : undefined;
  const waveRefs = mixPoolActive
    ? waves.map((wave) => {
      const pool = wave.pool
        .map((id) => getMonster(id))
        .filter((monster): monster is MonsterDef => monster?.tier === MonsterTier.Normal);
      const size = Math.max(1, pool.length);
      return {
        hp: pool.reduce((sum, monster) => sum + monster.hp, 0) / size,
        damage: pool.reduce((sum, monster) => sum + monster.damage, 0) / size,
        exp: pool.reduce((sum, monster) => sum + monster.exp, 0) / size,
      };
    })
    : undefined;

  const rawBosses: StageBossSpawn[] = [];
  if (stage) {
    rawBosses.push(...stage.minis);
    if (stage.mvp) rawBosses.push(stage.mvp);
  } else if (special) {
    rawBosses.push(...listSpecialStageBosses(special, { arenaChallengeRules: useArenaChallenges }));
  }

  const bosses = rawBosses
    .map((b, idx) => ({
      ...b,
      t: b.t ?? Math.round(((idx + 1) / Math.max(1, rawBosses.length)) * runLengthSec),
    }))
    .sort((a, b) => a.t - b.t);

  return {
    stageId,
    mapId,
    ...(stage?.spawnCell ? { spawnCell: stage.spawnCell } : {}),
    stageTier,
    runLengthSec,
    mvpTimeSec: stage?.mvpTime ?? MVP_TIMED_WINDOW_SEC,
    ...(stage?.mobLevel !== undefined ? { mobLevel: stage.mobLevel } : {}),
    ...(jobCap !== undefined && { jobCap }),
    ...(stage?.jobExp !== undefined && { jobExpMult: stage.jobExp }),
    charExpMult,
    gemExpMult,
    isSeason,
    isArena,
    ...(useArenaChallenges && { arenaChallengeRules: true as const }),
    ...(monsterScalingRules && { monsterScalingRules: true as const }),
    ...(stageRampRules && { stageRampRules: true as const }),
    ...(definition?.ramp && { ramp: definition.ramp }),
    ...(definition?.hpGrowth !== undefined && { hpGrowthSec: definition.hpGrowth }),
    ...(definition?.mobHpBy && { mobHpBy: definition.mobHpBy }),
    ...(scaling?.mobHp !== undefined && { mobHpMult: scaling.mobHp }),
    ...(scaling?.mobAtk !== undefined && { mobAtkMult: scaling.mobAtk }),
    ...(scaling?.mobDmg !== undefined && { mobDmgMult: scaling.mobDmg }),
    ...(scaling?.climb !== undefined && { climb: scaling.climb }),
    ...(scaling?.hpClimb !== undefined && { hpClimb: scaling.hpClimb }),
    ...(scaling?.mobCurve !== undefined && { mobCurve: scaling.mobCurve }),
    waves,
    bosses,
    defaultPool,
    ...(mixPool && mixPool.length > 0 && { mixPool }),
    ...(waveRefs && { waveRefs }),
    ...(stage?.eliteMonsterId && { eliteMonsterId: stage.eliteMonsterId }),
  };
}

/** 建立初始波次狀態 */
export function createWaveSpawnerState(
  script: ResolvedStageScript,
  difficulty: DifficultyConfig,
): WaveSpawnerState {
  const eventsMult = Math.max(0.25, difficulty.events);
  return {
    script,
    spawnAcc: 0,
    waveIndex: 0,
    nextBossIndex: 0,
    nextEliteAtSec: DEFAULT_ELITE_INTERVAL_SEC / eventsMult,
    nextHordeAtSec: DEFAULT_HORDE_INTERVAL_SEC / eventsMult,
    hordeRemainingMs: 0,
    mvpEnrageAtSec: null,
    mvpEnraged: false,
    meteorsOn: false,
    pendingMeteors: [],
    t3TotemTimerSec: 60,
    t3PulseTimerSec: T3_TOTEM.every,
    t3CasterTimerSec: T3_CASTER_INTERVAL_SEC,
    meteorAcc: 0,
  };
}

/** 轉換 RuntimeMonster 為公開唯讀 BattleMonsterState */
export function toPublicMonsterState(m: RuntimeMonster): BattleMonsterState {
  const telegraph: BattleAttackTelegraph | undefined = m.telegraph
    ? {
        kind: m.telegraph.kind,
        x: m.telegraph.x,
        y: m.telegraph.y,
        radius: m.telegraph.radius,
        remainingMs: Math.max(0, Math.round(m.telegraph.remainingMs)),
        totalMs: m.telegraph.totalMs,
        fx: m.telegraph.fx,
      }
    : undefined;

  const state: { -readonly [Key in keyof BattleMonsterState]: BattleMonsterState[Key] } = {
    id: m.id,
    defId: m.defId,
    name: m.def.name,
    sprite: m.def.sprite ?? m.defId,
    tier: m.tier,
    elite: m.elite,
    enraged: m.enraged,
    x: m.x,
    y: m.y,
    vx: m.vx,
    vy: m.vy,
    facingX: m.facingX,
    facingY: m.facingY,
    radius: m.radius,
    scale: m.scale,
    hp: Math.max(0, Math.round(m.hp)),
    maxHp: Math.max(1, Math.round(m.maxHp)),
    speed: m.def.speed * m.speedMult,
    damage: m.damage,
    exp: m.exp,
    hitFlashMs: Math.max(0, Math.round(m.hitFlashMs)),
    attackCooldownMs: Math.max(0, Math.round(m.attackCooldownMs)),
    telegraph,
    statuses: toPublicMonsterStatuses(m.statuses),
  };
  if (m.isT3Unit) state.isT3Unit = true;
  if (m.rangedAnimLeftMs) state.rangedAttackAnimMs = MONSTER_ATTACK_ANIMATION_MS - m.rangedAnimLeftMs;
  if (m.meleeAnimLeftMs) state.meleeAttackAnimMs = MONSTER_ATTACK_ANIMATION_MS - m.meleeAnimLeftMs;
  if (m.hurtAnimLeftMs) state.hurtAnimMs = MONSTER_HURT_ANIMATION_MS - m.hurtAnimLeftMs;
  return state;
}

/** 在玩家周圍安全距離選取可走生成點（對齊 `Co.spawnPoint`） */
export function pickSpawnPoint(
  playerX: number,
  playerY: number,
  bounds: BattleMapBounds,
  minDist: number,
  maxDist: number,
  rng: () => number,
): { readonly x: number; readonly y: number } {
  const pad = 40;
  for (let attempt = 0; attempt < 16; attempt++) {
    const angle = rng() * Math.PI * 2;
    const dist = minDist + rng() * Math.max(10, maxDist - minDist);
    const x = Math.max(pad, Math.min(bounds.width - pad, playerX + Math.cos(angle) * dist));
    const y = Math.max(pad, Math.min(bounds.height - pad, playerY + Math.sin(angle) * dist));
    if (!bounds.isWalkable || bounds.isWalkable(x, y)) {
      return { x, y };
    }
  }
  const fallbackX = Math.max(pad, Math.min(bounds.width - pad, playerX + minDist));
  const fallbackY = Math.max(pad, Math.min(bounds.height - pad, playerY));
  return { x: fallbackX, y: fallbackY };
}

/** 原作 `Co.spawnEnemy` 的 `g.damage`：怪物傷害在開場 450 秒內由 30% 爬升到 100%。 */
const MOB_DAMAGE_RAMP_BASE = 0.3;
const MOB_DAMAGE_RAMP_SEC = 450;

/**
 * 怪物前期傷害爬升倍率（原作 `g.damage = 0.3 + 0.7 * min(1, time / 450)`）。
 *
 * 只在 `monsterScalingRules` 開啟時套用；舊續玩與舊重播沿用原本的滿值傷害。
 */
export function mobDamageRamp(elapsedSec: number): number {
  return MOB_DAMAGE_RAMP_BASE + (1 - MOB_DAMAGE_RAMP_BASE) * Math.min(1, Math.max(0, elapsedSec) / MOB_DAMAGE_RAMP_SEC);
}

/** 保留第 352 批用於舊紀錄的參考曲線。 */
function legacyCurveRamp(time: number): { hp: number; damage: number } {
  const progress = Math.min(1, time / 450);
  const early = 0.24 + 0.76 * Math.min(1, time / 60);
  return { hp: (0.104 + 0.896 * progress) * early, damage: 0.3 + 0.7 * progress };
}

/** 依原作 `mO` 換算目前倍率。只有血量另受開場 `early` 曲線影響。 */
function stageRamp(ramp: StageRamp | undefined, elapsedSec: number): { hp: number; damage: number; gems: number } {
  if (!ramp) return { hp: 1, damage: 1, gems: 1 };
  const time = Math.max(0, elapsedSec);
  const progress = Math.min(1, time / ramp.full);
  const early = ramp.early ? ramp.early.hp + (1 - ramp.early.hp) * Math.min(1, time / ramp.early.until) : 1;
  return {
    hp: (ramp.hp + (1 - ramp.hp) * progress) * early,
    damage: ramp.damage + (1 - ramp.damage) * progress,
    gems: ramp.gems + (1 - ramp.gems) * progress,
  };
}

/** 原作 `iw`：關卡在指定時間的基準血量與傷害曲線（波次平均 × 各倍率）。 */
function stageCurve(script: ResolvedStageScript, time: number): { hp: number; dmg: number } {
  const wave = script.waves.find((row) => time >= row.from && time < row.to) ?? script.waves.at(-1)!;
  const pool = wave.pool
    .map((id) => getMonster(id))
    .filter((monster): monster is MonsterDef => monster?.tier === MonsterTier.Normal);
  const size = Math.max(1, pool.length);
  const averageHp = pool.reduce((sum, monster) => sum + monster.hp, 0) / size;
  const averageDamage = pool.reduce((sum, monster) => sum + monster.damage, 0) / size;
  const ramp = script.stageRampRules ? stageRamp(script.ramp, time) : legacyCurveRamp(time);
  const progress = Math.min(1, time / Math.max(1, script.runLengthSec));
  const climb = script.climb !== undefined ? 1 + (script.climb - 1) * progress : 1;
  const hpClimb = script.hpClimb !== undefined ? 1 + (script.hpClimb - 1) * Math.sqrt(progress) : 1;
  const hpGrowth = (script.stageRampRules ? script.hpGrowthSec : undefined) ?? DEFAULT_HP_GROWTH_SEC;
  return {
    hp: averageHp * (1 + time / hpGrowth) * ramp.hp * (script.mobHpMult ?? 1) * climb * hpClimb,
    dmg: averageDamage * ramp.damage * (script.mobAtkMult ?? 1) * climb * (script.mobDmgMult ?? 1),
  };
}

/** 原作 `SX`（`_j`）：依 `mobCurve.like` 的參考關卡曲線換算血量與傷害倍率。 */
export function mobCurveMultiplier(
  script: ResolvedStageScript, time: number,
): { readonly hp: number; readonly dmg: number } {
  const curve = script.mobCurve;
  if (!curve) return { hp: 1, dmg: 1 };
  const reference = resolveStageScript(curve.like, false, true, true, script.stageRampRules);
  const shared = Math.min(120, script.runLengthSec, reference.runLengthSec);
  const mapped = time <= shared
    ? time
    : shared + (time - shared) * (reference.runLengthSec - shared) / Math.max(1, script.runLengthSec - shared);
  const current = stageCurve(script, time);
  const target = stageCurve(reference, mapped);
  return {
    hp: current.hp > 0 ? (target.hp * curve.mult) / current.hp : 1,
    dmg: current.dmg > 0 ? (target.dmg * curve.mult) / current.dmg : 1,
  };
}

/** 依經過秒數取得目前波次索引；超出範圍時沿用最後一波（原作 `Co.spawnEnemy`）。 */
function waveRefIndex(waves: readonly StageWaveDefinition[], elapsedSec: number): number {
  const index = waves.findIndex((wave) => elapsedSec >= wave.from && elapsedSec < wave.to);
  return index < 0 ? Math.max(0, waves.length - 1) : index;
}

/** 依原作 mJ 與 spawnEnemy 的各階段取整，計算新局普通怪的數值。 */
function nativeStageMobStats(
  def: MonsterDef, script: ResolvedStageScript, time: number, difficultyHp: number, difficultyDamage: number,
  elite: boolean, waveHpScale: number, waveDamageScale: number,
): { hp: number; damage: number; gems: number } {
  const ramp = stageRamp(script.ramp, time);
  const timeGrowth = 1 + time / (script.hpGrowthSec ?? DEFAULT_HP_GROWTH_SEC);
  const scaling = script.monsterScalingRules === true;
  const mobHp = scaling ? script.mobHpMult ?? 1 : 1;
  const mobAtk = scaling ? script.mobAtkMult ?? 1 : 1;
  const mobDmg = scaling ? script.mobDmgMult ?? 1 : 1;
  const progress = Math.min(1, time / script.runLengthSec);
  const climb = scaling && script.climb !== undefined ? 1 + (script.climb - 1) * progress : 1;
  const hpClimb = scaling && script.hpClimb !== undefined ? 1 + (script.hpClimb - 1) * Math.sqrt(progress) : 1;
  const curve = scaling ? mobCurveMultiplier(script, time) : { hp: 1, dmg: 1 };

  let hp = Math.round(def.hp * timeGrowth * difficultyHp * (elite ? ELITE_MULTIPLIERS.hp : 1));
  let damage = Math.round(def.damage * (elite ? ELITE_MULTIPLIERS.damage : 1));
  hp = Math.max(1, Math.round(hp * ramp.hp * mobHp * waveHpScale));
  damage = Math.max(1, Math.round(damage * ramp.damage * waveDamageScale * mobAtk));
  hp = Math.round(Math.round(hp * climb) * hpClimb);
  damage = Math.round(damage * climb);
  hp = Math.max(1, Math.round(hp * curve.hp));
  damage = Math.max(1, Math.round(damage * curve.dmg));
  return {
    hp: Math.max(1, Math.round(hp * NON_ENDLESS_HP_FACTOR)),
    damage: Math.round(damage * difficultyDamage * mobDmg),
    gems: ramp.gems,
  };
}

/** 依關卡規則建立怪物，並在生成時固定結晶經驗倍率（原作 `Co.spawnEnemy`）。 */
export function createRuntimeMonster(params: {
  readonly id: number;
  readonly defId: string;
  readonly x: number;
  readonly y: number;
  readonly elapsedSec: number;
  readonly difficulty: DifficultyConfig;
  readonly stageTier: StageTier;
  readonly gemExpMult: number;
  readonly elite: boolean;
  readonly speedMult?: number;
  readonly isT3Unit?: boolean;
  readonly stats?: StageBossSpawn['stats'];
  readonly script?: ResolvedStageScript;
}): RuntimeMonster | null {
  const base = getMonster(params.defId) ?? getMonster('poring');
  if (!base) return null;
  const mobLevel = base.tier === MonsterTier.Normal ? params.script?.mobLevel : undefined;
  const def = params.stats ? { ...base, ...params.stats }
    : mobLevel === undefined ? base : { ...base, level: mobLevel };

  const isBoss = def.tier === MonsterTier.Mini || def.tier === MonsterTier.Mvp;
  const t3Count = params.stageTier >= 3 ? countTier3Modifiers(params.difficulty) : 0;
  const t3BossUp = params.stageTier >= 3 && params.difficulty.bossUp === 1;

  // 難度倍率（含 Tier 3 修飾詞遞增）
  const baseMobScale = params.script?.baseMobScale ?? 1;
  const exactSliders = baseMobScale !== 1 && t3Count === 0;
  const mobHpMult = (exactSliders ? params.difficulty.hp : scaleByTier3Modifiers(params.difficulty.hp, t3Count)) * baseMobScale;
  const mobDmgMult = (exactSliders ? params.difficulty.damage : scaleByTier3Modifiers(params.difficulty.damage, t3Count)) * baseMobScale;
  const timeGrowth = isBoss ? 1 : 1 + params.elapsedSec / DEFAULT_HP_GROWTH_SEC;

  // 原作 `Co.spawnEnemy`：mixPool 模式下以目前波次池的平均血量、傷害與結晶經驗縮放，
  // 讓「整關怪物都會出現」的同時維持各波次的難度曲線。
  const waveRef = !isBoss && params.script?.mixPool
    ? params.script.waveRefs?.[waveRefIndex(params.script.waves, params.elapsedSec)]
    : undefined;
  const waveHpScale = waveRef && def.hp > 0 ? waveRef.hp / def.hp : 1;
  const waveDamageScale = waveRef && def.damage > 0 ? waveRef.damage / def.damage : 1;
  // 角色 Base／Job 經驗取怪物原始 exp。只有結晶倍率採用原作的 b。
  const waveGemScale = waveRef && def.exp > 0 ? waveRef.exp / def.exp : 1;

  // 原作 `script.mobHp`／`script.mobAtk` 是關卡層級的怪物血量與傷害倍率（例如 payon_cave 系列 0.791／0.857）。
  const script = params.script;
  const monsterScaling = script?.monsterScalingRules === true;
  const stageHpMult = monsterScaling ? (script?.mobHpMult ?? 1) : 1;
  const stageDamageMult = monsterScaling ? (script?.mobAtkMult ?? 1) : 1;

  let hp: number;
  let dmg: number;
  let gemRamp = 1;
  const native = script?.stageRampRules && !isBoss && script.stageId !== 'pyramid'
    ? nativeStageMobStats(def, script, params.elapsedSec, mobHpMult, mobDmgMult, params.elite,
        waveRef ? waveHpScale : script.mobHpBy?.[def.id] ?? 1, waveDamageScale)
    : undefined;
  if (native) {
    hp = native.hp;
    dmg = native.damage;
    gemRamp = native.gems;
  } else {
    hp = def.hp * waveHpScale * timeGrowth * mobHpMult * stageHpMult * NON_ENDLESS_HP_FACTOR;
    dmg = def.damage * waveDamageScale * mobDmgMult * stageDamageMult;
    // 原作 `g.damage`：開場怪物傷害只有 30%，450 秒後才到 100%。
    if (monsterScaling && !isBoss) dmg *= mobDamageRamp(params.elapsedSec);
    // 原作 `climb`／`hpClimb`／`mobCurve`：金字塔有自己的原生曲線路徑，不重複套用。
    if (monsterScaling && !isBoss && params.script && params.script.stageId !== 'pyramid') {
      const progress = Math.min(1, params.elapsedSec / Math.max(1, params.script.runLengthSec));
      const climb = params.script.climb !== undefined ? 1 + (params.script.climb - 1) * progress : 1;
      const hpClimb = params.script.hpClimb !== undefined
        ? 1 + (params.script.hpClimb - 1) * Math.sqrt(progress) : 1;
      hp *= climb * hpClimb;
      dmg *= climb;
      const curve = mobCurveMultiplier(params.script, params.elapsedSec);
      hp *= curve.hp;
      dmg *= curve.dmg;
    }

    if (params.elite && !isBoss) {
      hp *= ELITE_MULTIPLIERS.hp;
      dmg *= ELITE_MULTIPLIERS.damage;
    }
    if (!isBoss && params.script?.stageId === 'pyramid') {
      const native = pyramidMobStats(def, params.script, params.elapsedSec, mobHpMult, mobDmgMult, params.elite);
      hp = native.hp;
      dmg = native.damage;
      gemRamp = native.gems;
    }

    if (isBoss && t3BossUp) {
      hp *= T3_BOSS_UP.hp;
      dmg *= T3_BOSS_UP.dmg;
    }

    hp = Math.max(1, Math.round(hp));
    dmg = Math.max(1, Math.round(dmg));
  }
  const maxHp = hp;
  const damage = dmg;
  const speedMult = params.speedMult ?? 1;
  const elite = params.elite && !isBoss;
  // 保留碰撞半徑規則。原作 mJ 的精靈倍率和碰撞半徑分開計算。
  const radiusScale = elite ? 1.3 : 1;
  const scale = (def.scale ?? 1) * (elite ? 1.35 : 1);

  return {
    id: params.id,
    defId: def.id,
    def,
    tier: def.tier,
    elite,
    isT3Unit: Boolean(params.isT3Unit),
    bossBrainHaste: 1,
    enraged: false,
    x: params.x,
    y: params.y,
    vx: 0,
    vy: 0,
    kx: 0,
    ky: 0,
    facingX: 0,
    facingY: 1,
    radius: def.radius * radiusScale,
    scale,
    hp: maxHp,
    maxHp,
    baseDamage: damage,
    damage,
    speedMult,
    exp: def.exp,
    gemMult: gemRamp * params.gemExpMult * waveGemScale,
    hitFlashMs: 0,
    attackCooldownMs: 600,
    telegraph: null,
    statuses: createEmptyMonsterStatuses(),
    dead: false,
    bornAtSec: params.elapsedSec,
  };
}

const payonCave = getStageById('payon_cave')!;
const PYRAMID_CURVE_MULT = 1.3 * 1.15 * 1.1 * 1.12;

/** 原作 soul_linker `cO`、`iw`、`SX`、`mO`（@2686040）及 main `spawnEnemy`（@605727）。 */
function pyramidMobStats(
  monster: MonsterDef,
  script: ResolvedStageScript,
  elapsed: number,
  hpDifficulty: number,
  damageDifficulty: number,
  elite: boolean,
): { hp: number; damage: number; gems: number } {
  const ramp = (time: number) => {
    const progress = Math.min(1, time / 450);
    const early = 0.24 + 0.76 * Math.min(1, time / 60);
    return { hp: (0.104 + 0.896 * progress) * early, damage: 0.3 + 0.7 * progress, gems: 0.25 + 0.75 * progress };
  };
  const average = (waves: readonly StageWaveDefinition[], time: number) => {
    const wave = waves.find((row) => time >= row.from && time < row.to) ?? waves.at(-1)!;
    const pool = wave.pool.map(getMonster).filter((def): def is MonsterDef => def?.tier === MonsterTier.Normal);
    const size = Math.max(1, pool.length);
    return { hp: pool.reduce((sum, def) => sum + def.hp, 0) / size,
      damage: pool.reduce((sum, def) => sum + def.damage, 0) / size };
  };
  const caveTime = elapsed <= 120 ? elapsed : 120 + (elapsed - 120) * ((payonCave.runLength ?? 1020) - 120) / 600;
  const cave = average(payonCave.waves!, caveTime);
  const caveRamp = ramp(caveTime);
  const current = average(script.waves, elapsed);
  const currentRamp = ramp(elapsed);
  const timeGrowth = 1 + elapsed / DEFAULT_HP_GROWTH_SEC;
  const climbProgress = Math.min(1, elapsed / script.runLengthSec);
  const climb = 1 + (2.059 - 1) * climbProgress;
  const hpClimb = 1 + (2.091 - 1) * Math.sqrt(climbProgress);
  const currentHp = current.hp * timeGrowth * currentRamp.hp * 0.791 * climb * hpClimb;
  const currentDamage = current.damage * currentRamp.damage * 0.857 * climb * 0.75;
  const hpCurve = cave.hp * (1 + caveTime / DEFAULT_HP_GROWTH_SEC) * caveRamp.hp * PYRAMID_CURVE_MULT / currentHp;
  const damageCurve = cave.damage * caveRamp.damage * 0.75 * PYRAMID_CURVE_MULT / currentDamage;

  let hp = Math.round(monster.hp * timeGrowth * hpDifficulty * (elite ? ELITE_MULTIPLIERS.hp : 1));
  hp = Math.max(1, Math.round(hp * currentRamp.hp * 0.791));
  hp = Math.round(Math.round(hp * climb) * hpClimb);
  hp = Math.max(1, Math.round(hp * hpCurve)) * NON_ENDLESS_HP_FACTOR;
  let damage = Math.round(monster.damage * (elite ? ELITE_MULTIPLIERS.damage : 1));
  damage = Math.max(1, Math.round(damage * currentRamp.damage * 0.857));
  damage = Math.max(1, Math.round(Math.round(damage * climb) * damageCurve)) * damageDifficulty * 0.75;
  return { hp, damage, gems: currentRamp.gems };
}

/** 取得目前時間對應的波次索引與設定 */
export function findCurrentWave(
  script: ResolvedStageScript,
  elapsedSec: number,
): { readonly index: number; readonly wave: StageWaveDefinition } {
  const idx = script.waves.findIndex((w) => elapsedSec >= w.from && elapsedSec < w.to);
  const resolvedIdx = idx >= 0 ? idx : Math.max(0, script.waves.length - 1);
  const wave = script.waves[resolvedIdx] ?? {
    from: 0,
    to: script.runLengthSec,
    pool: script.defaultPool,
    perSecond: 1.5,
    maxAlive: 50,
  };
  return { index: resolvedIdx, wave };
}

export interface SpawnTickHost {
  readonly elapsedSec: number;
  readonly dtSec: number;
  readonly playerX: number;
  readonly playerY: number;
  readonly bounds: BattleMapBounds;
  readonly difficulty: DifficultyConfig;
  readonly isStory: boolean;
  /** 是否正處於勝利後 15 秒撿寶寬限期（寬限期內不觸發流星雨，對齊 `this.closeAt >= 0`）。 */
  readonly lootGraceActive?: boolean;
  readonly holdThroneSpawns?: boolean;
  readonly monsters: readonly RuntimeMonster[];
  readonly rng: () => number;
  nextMonsterId(): number;
  addMonster(monster: RuntimeMonster): void;
  onBossAnnounce(defId: string, tier: 'mini' | 'mvp', x: number, y: number): void;
  onBossEnrage(monster: RuntimeMonster): void;
  onDismissShaman?(monster: RuntimeMonster): void;
  emitBattleEvent?(event: BattleEvent): void;
  onAnnounce?(key: string, args?: Readonly<Record<string, string | number>>): void;
  onHordeAnnounce(durationMs: number): void;
  onMeteorHurtPlayer(rawDamage: number): void;
  /** 流星 1.15 秒落地結算（同時傷害玩家與擊殺半徑內非頭目怪物，對齊 `Co.meteorRain`）。 */
  onMeteorImpact?(x: number, y: number, radius: number, hpFraction: number): void;
  emitFx(x: number, y: number, radius: number, fx: string, durationMs?: number): void;
  emitSfx?(sound: string, volume?: number): void;
}

/** 原作 `hordeAtWalls`：沿王座四邊排列，遇到障礙時朝中心內縮。 */
function throneHordePoint(
  index: number,
  count: number,
  rng: () => number,
  reachable?: BattleMapBounds['isWalkable'],
): { readonly x: number; readonly y: number } | undefined {
  const half = THRONE_RADIUS - 40;
  const distance = (index + rng() * 0.5) / count * 8 * half;
  const side = Math.min(3, Math.floor(distance / (2 * half)));
  const offset = distance - side * 2 * half - half;
  const sides = [[offset, -half], [half, offset], [-offset, half], [-half, -offset]] as const;
  const [dx, dy] = sides[side]!;
  let x = THRONE_CENTER.x + dx;
  let y = THRONE_CENTER.y + dy;
  for (let attempt = 0; attempt <= 4; attempt++) {
    if (!reachable || reachable(x, y)) return { x, y };
    x += (THRONE_CENTER.x - x) * 0.08;
    y += (THRONE_CENTER.y - y) * 0.08;
  }
  return undefined;
}

/** 依原作 `clearMobs` 為登場前已存在的普通怪排定消失時間。 */
function scheduleMvpClear(state: WaveSpawnerState, host: SpawnTickHost): void {
  state.mvpClearUntilSec = host.elapsedSec + 1.2;
  for (const monster of host.monsters) {
    if (monster.dead || monster.tier !== MonsterTier.Normal || monster.mvpSummon || monster.mvpClearAtSec !== undefined) continue;
    monster.mvpClearAtSec = host.elapsedSec + host.rng() * 1.2;
  }
}

/** 同組頭目到場後，嘗試在第一隻塔羅附近的可走點生成。 */
function sewerSiblingSpawn(
  defId: string, host: SpawnTickHost, bounds: BattleMapBounds,
): { x: number; y: number } | undefined {
  if (getMonster(defId)?.group !== 'tarou') return undefined;
  const sibling = host.monsters.find((monster) => !monster.dead && monster.def.group === 'tarou');
  if (!sibling) return undefined;
  const angle = host.rng() * Math.PI * 2;
  const x = Math.max(0, Math.min(bounds.width, sibling.x + Math.cos(angle) * 90));
  const y = Math.max(0, Math.min(bounds.height, sibling.y + Math.sin(angle) * 90));
  if (!bounds.isWalkable) return { x, y };
  const point = nearestWalkablePoint(bounds.isWalkable, bounds.width, bounds.height, x, y);
  return bounds.isWalkable(point.x, point.y) ? point : undefined;
}

/** 推進單步波次生成、頭目排程、精英、獸潮、MVP 狂暴與 Tier 3 修飾詞（對齊 `Co.spawn`） */
export function tickWaveSpawner(state: WaveSpawnerState, host: SpawnTickHost): void {
  const { script } = state;
  const { elapsedSec, dtSec, difficulty, rng } = host;
  const pyramid = script.stageId === 'pyramid';
  const { width, height, spawnX, spawnY, isWalkable } = host.bounds;
  if ((pyramid || script.stageId === 'deep_tide_rift') && isWalkable) {
    state.connectedSpawnable ??= connectedWalkablePoints(isWalkable, width, height, spawnX, spawnY);
  }
  const spawnBounds = state.connectedSpawnable
    ? { ...host.bounds, isWalkable: state.connectedSpawnable }
    : host.bounds;

  // 1. 獸潮橫幅倒數
  if (state.hordeRemainingMs > 0) {
    state.hordeRemainingMs = Math.max(0, state.hordeRemainingMs - dtSec * 1000);
  }

  // 清場走移除流程，跳過擊殺、掉落與死亡觸發。
  if (state.mvpClearUntilSec !== undefined) {
    for (const monster of host.monsters) {
      if (monster.dead || monster.mvpClearAtSec === undefined || monster.mvpClearAtSec > elapsedSec + 1e-9) continue;
      monster.dead = true;
      monster.hp = 0;
      host.emitFx(monster.x, monster.y, 22, 'fx_smoke');
    }
    if (elapsedSec + 1e-9 >= state.mvpClearUntilSec) state.mvpClearUntilSec = undefined;
  }

  // 2. 頭目（Mini / MVP）排程登場
  const nextBoss = host.isStory ? undefined : script.bosses[state.nextBossIndex];
  if (nextBoss && elapsedSec >= nextBoss.t) {
    const throneKing = script.stageId === 'goblin_throne' && nextBoss.id === 'goblin_king_t';
    const sibling = script.stageRampRules && script.stageId === 'sewer'
      ? sewerSiblingSpawn(nextBoss.id, host, spawnBounds) : undefined;
    let pt = throneKing ? THRONE_PERCH
      : sibling ?? pickSpawnPoint(host.playerX, host.playerY, spawnBounds, 380, 520, rng);
    if (state.connectedSpawnable && !state.connectedSpawnable(pt.x, pt.y)) {
      pt = nearestWalkablePoint(state.connectedSpawnable, width, height, pt.x, pt.y) ?? { x: host.playerX, y: host.playerY };
    }
    const boss = createRuntimeMonster({
      id: host.nextMonsterId(),
      defId: nextBoss.id,
      stats: nextBoss.stats,
      x: pt.x,
      y: pt.y,
      elapsedSec,
      difficulty,
      stageTier: script.stageTier,
      gemExpMult: script.gemExpMult,
      elite: false,
    });
    if (boss) {
      host.addMonster(boss);
      state.nextBossIndex += 1;
      const announceTier: 'mini' | 'mvp' = boss.tier === MonsterTier.Mvp ? 'mvp' : 'mini';
      host.onBossAnnounce(boss.defId, announceTier, boss.x, boss.y);

      // 特殊副本原本沒有最終 MVP 限時。追加的巴風特登場時也保留這項規則。
      if (!script.arenaChallengeRules && state.nextBossIndex >= script.bosses.length
        && boss.tier === MonsterTier.Mvp && !throneKing) {
        state.mvpEnrageAtSec = elapsedSec + script.mvpTimeSec;
        if (script.stageRampRules && !pyramid) {
          scheduleMvpClear(state, host);
        }
      }
    }
  }

  if (!host.isStory) {
    tickFestivalRare(state, host);
    if (script.stageTier >= 3 && difficulty.caster === 1) tickShamanCaster(state, pyramid ? { ...host, bounds: spawnBounds } : host);
    if (pyramid && difficulty.totem === 1) tickPyramidTotems(state, { ...host, bounds: spawnBounds });
  }

  // 3. 推進排程中的流星雨（0s 預警 → 0.5s 特效 → 1.15s 落地傷害與擊殺非頭目，對齊 `Co.meteorRain`）
  const dtMs = dtSec * 1000;
  for (let i = state.pendingMeteors.length - 1; i >= 0; i--) {
    const meteor = state.pendingMeteors[i]!;
    meteor.elapsedMs += dtMs;
    // 固定步長的小數誤差不應延後正好落在同一計時邊界的特效。
    const ageMs = meteor.elapsedMs + 1e-6;
    if (!meteor.fxEmitted && ageMs >= METEOR_FX_DELAY_MS) {
      meteor.fxEmitted = true;
      host.emitFx(meteor.x, meteor.y, meteor.radius, 'str_meteor', 650);
      host.emitSfx?.('meteor', 0.4);
    }
    if (ageMs >= METEOR_IMPACT_DELAY_MS) {
      const hpFraction = 0.15 + meteor.overSecAtSpawn * 0.02;
      if (host.onMeteorImpact) {
        host.onMeteorImpact(meteor.x, meteor.y, meteor.radius, hpFraction);
      } else if (Math.hypot(host.playerX - meteor.x, host.playerY - meteor.y) < meteor.radius) {
        host.onMeteorHurtPlayer(hpFraction);
      }
      state.pendingMeteors.splice(i, 1);
    }
  }

  // 跳時可讓多場首領戰同時到期。等最終 MVP 登場後，再用它的完整限時判定流星雨。
  const finalBoss = script.bosses.at(-1);
  const awaitingMvp = state.nextBossIndex < script.bosses.length
    && finalBoss !== undefined && finalBoss.t <= elapsedSec && getMonster(finalBoss.id)?.tier === MonsterTier.Mvp;
  const noDeadline = script.stageId === 'goblin_throne' || Boolean(state.festivalRare?.position);
  const timeUpSec = state.mvpEnrageAtSec ?? (noDeadline || awaitingMvp ? Infinity : script.runLengthSec);
  if (!host.isStory && !host.lootGraceActive && elapsedSec >= timeUpSec) {
    if (!state.meteorsOn) {
      state.meteorsOn = true;
      state.mvpEnraged = true;
      host.onAnnounce?.('¡Se acabó el tiempo! Lluvia de meteoritos');
    }
    const overSec = Math.max(0, elapsedSec - timeUpSec);
    state.meteorAcc += dtSec * Math.min(6, 1.5 + overSec / 8);
    while (state.meteorAcc >= 1) {
      state.meteorAcc -= 1;
      const angle = rng() * Math.PI * 2;
      const dist = rng() < 0.5 ? 0 : 60 + rng() * 220;
      const mx = host.playerX + Math.cos(angle) * dist;
      const my = host.playerY + Math.sin(angle) * dist;
      host.emitFx(mx, my, METEOR_RADIUS, 'tex_magic_target', METEOR_IMPACT_DELAY_MS);
      state.pendingMeteors.push({
        x: mx,
        y: my,
        radius: METEOR_RADIUS,
        overSecAtSpawn: overSec,
        elapsedMs: 0,
        fxEmitted: false,
      });
    }
  }

  // 若最終 MVP 已經出現，不再持續刷普通小怪
  if (state.mvpEnrageAtSec !== null || state.festivalRare?.position) return;

  // 4. 更新目前波次
  const { index, wave } = findCurrentWave(script, elapsedSec);
  state.waveIndex = index;
  // 原作 `Co`：有 mixPool 時一般生成也從整關聯集抽。
  const pool = script.mixPool ?? (wave.pool.length > 0 ? wave.pool : script.defaultPool);

  // 5. 獸潮生成（對齊 `Co.horde` 與王座的 `hordeAtWalls`）
  const eventsMult = Math.max(0.25, difficulty.events);
  if (!host.isStory && !script.isArena && elapsedSec >= state.nextHordeAtSec && elapsedSec < script.runLengthSec) {
    state.nextHordeAtSec += DEFAULT_HORDE_INTERVAL_SEC / eventsMult;
    if (host.holdThroneSpawns) return;
    const hordeCount = Math.round(Math.min(120, 36 + elapsedSec / 8) * difficulty.count);
    const ringRadius = 560;
    const originalCount = host.monsters.length;
    const alongWalls = script.stageId === 'goblin_throne';
    const reachableWall = alongWalls && spawnBounds.isWalkable
      ? connectedWalkablePoints(spawnBounds.isWalkable, host.bounds.width, host.bounds.height, host.playerX, host.playerY)
      : undefined;
    for (let i = 0; i < hordeCount; i++) {
      let x: number;
      let y: number;
      if (alongWalls) {
        const point = throneHordePoint(i, hordeCount, rng, reachableWall);
        if (!point) continue;
        ({ x, y } = point);
      } else {
        const angle = (i / hordeCount) * Math.PI * 2 + (rng() - 0.5) * 0.04;
        const r = ringRadius + rng() * 60;
        x = Math.max(40, Math.min(host.bounds.width - 40, host.playerX + Math.cos(angle) * r));
        y = Math.max(40, Math.min(host.bounds.height - 40, host.playerY + Math.sin(angle) * r));
        if (spawnBounds.isWalkable && !spawnBounds.isWalkable(x, y)) continue;
      }
      const defId = pool[Math.floor(rng() * pool.length)] ?? 'poring';
      const mob = createRuntimeMonster({
        id: host.nextMonsterId(),
        defId,
        x,
        y,
        elapsedSec,
        difficulty,
        stageTier: script.stageTier,
        gemExpMult: script.gemExpMult,
        script,
        elite: false,
        speedMult: HORDE_SPEED_MULT,
      });
      if (mob) host.addMonster(mob);
    }
    if (host.monsters.length > originalCount) {
      state.hordeRemainingMs = HORDE_ANNOUNCE_MS;
      host.emitSfx?.('mc_loud', 0.5);
      host.onHordeAnnounce(HORDE_ANNOUNCE_MS);
    }
  }

  if (host.holdThroneSpawns) return;

  // 6. 一般波次持續刷怪（前 30 秒暖機 20%→100%，並排程精英怪）
  const aliveCount = host.monsters.reduce((acc, m) => acc + (m.dead ? 0 : 1), 0);
  const warmup =
    elapsedSec < SPAWN_WARMUP_SEC
      ? SPAWN_WARMUP_MIN_RATIO + (1 - SPAWN_WARMUP_MIN_RATIO) * (elapsedSec / SPAWN_WARMUP_SEC)
      : 1;
  const effectiveMaxAlive = Math.max(1, Math.round(wave.maxAlive * difficulty.count * warmup));

  if (aliveCount < effectiveMaxAlive) {
    state.spawnAcc += dtSec * wave.perSecond * difficulty.count * warmup;
    while (state.spawnAcc >= 1) {
      state.spawnAcc -= 1;
      const picked = pool[Math.floor(rng() * pool.length)] ?? 'poring';
      const isElite = !host.isStory && elapsedSec >= state.nextEliteAtSec;
      const defId = isElite && script.eliteMonsterId && pool.includes(script.eliteMonsterId)
        ? script.eliteMonsterId : picked;
      if (isElite) {
        state.nextEliteAtSec += DEFAULT_ELITE_INTERVAL_SEC / eventsMult;
      }
      const pt = pickSpawnPoint(host.playerX, host.playerY, spawnBounds, 420, 620, rng);
      if (state.connectedSpawnable && !state.connectedSpawnable(pt.x, pt.y)) continue;
      const mob = createRuntimeMonster({
        id: host.nextMonsterId(),
        defId,
        x: pt.x,
        y: pt.y,
        elapsedSec,
        difficulty,
        stageTier: script.stageTier,
        gemExpMult: script.gemExpMult,
        script,
        elite: isElite,
      });
      if (mob) host.addMonster(mob);
    }
  }

  // 7. Tier 3 圖騰脈衝
  if (!pyramid && script.stageTier >= 3 && difficulty.totem === 1) {
    state.t3PulseTimerSec -= dtSec;
    if (state.t3PulseTimerSec <= 0) {
      state.t3PulseTimerSec = T3_TOTEM.every;
      for (const m of host.monsters) {
        if (m.dead) continue;
        m.statuses.totemArmorMs = Math.max(m.statuses.totemArmorMs, T3_TOTEM.secs * 1000);
        recomputeMonsterT3Damage(m);
      }
      host.emitFx(host.playerX, host.playerY, 220, 'fx_t3_totem', 600);
    }
  }
}

function tickFestivalRare(state: WaveSpawnerState, host: SpawnTickHost): void {
  const rare = state.festivalRare;
  if (!rare?.position || rare.spawned || host.lootGraceActive) return;
  for (const event of festivalRitualEvents(rare, host.elapsedSec - host.dtSec, host.elapsedSec)) host.emitBattleEvent?.(event);
  if (host.elapsedSec < rare.at - 1e-8) return;
  const boss = createRuntimeMonster({
    id: host.nextMonsterId(), defId: FESTIVAL_RARE_BOSS, ...rare.position, elapsedSec: host.elapsedSec,
    difficulty: host.difficulty, stageTier: state.script.stageTier, gemExpMult: state.script.gemExpMult, elite: false,
  });
  if (!boss) return;
  // 原作洛陽關卡覆寫 bossHp 與 mobDmg（soul @2693881）。
  boss.hp = boss.maxHp = Math.max(1, Math.round(boss.maxHp * 3_125_000 / boss.def.hp));
  boss.damage = boss.baseDamage = Math.max(1, Math.round(boss.baseDamage * 0.75));
  state.festivalRare = { ...rare, spawned: true };
  host.addMonster(boss);
  host.onBossAnnounce(boss.defId, 'mvp', boss.x, boss.y);
  if (state.script.stageRampRules && state.nextBossIndex >= state.script.bosses.length) scheduleMvpClear(state, host);
}

/** 原作 Sz.turns（main @406819）。逢偶數分鐘生成，普通關卡 MVP 出現後終止。 */
function tickShamanCaster(state: WaveSpawnerState, host: SpawnTickHost): void {
  const { script } = state;
  const mvpArrived = script.stageId !== 'goblin_throne'
    && script.bosses.slice(0, state.nextBossIndex).some(({ id }) => getMonster(id)?.tier === MonsterTier.Mvp);
  if (mvpArrived) {
    if (state.t3CasterTimerSec === Infinity) return;
    state.t3CasterTimerSec = Infinity;
    for (const monster of host.monsters) {
      if (!monster.dead && monster.mvpClearAtSec === undefined && isShamanCaster(monster)) host.onDismissShaman?.(monster);
    }
    return;
  }
  const scheduled = state.t3CasterTimerSec;
  if (host.elapsedSec < scheduled || scheduled >= script.runLengthSec) return;
  state.t3CasterTimerSec += T3_CASTER_INTERVAL_SEC;

  spawnShamanUnit(host, script, 't3_caster', scheduled);
}

/** 金字塔在奇數分鐘生成圖騰。每座圖騰有獨立脈衝時刻，最終頭目出場時清除。 */
function tickPyramidTotems(state: WaveSpawnerState, host: SpawnTickHost): void {
  const { script } = state;
  const totems = host.monsters.filter((monster) => monster.defId === 't3_totem' && !monster.dead);
  if (script.bosses.slice(0, state.nextBossIndex).some(({ id }) => getMonster(id)?.tier === MonsterTier.Mvp)) {
    state.t3TotemTimerSec = Infinity;
    for (const totem of totems) host.onDismissShaman?.(totem);
    return;
  }
  const scheduled = state.t3TotemTimerSec;
  if (host.elapsedSec >= scheduled && scheduled < script.runLengthSec) {
    state.t3TotemTimerSec += T3_CASTER_INTERVAL_SEC;
    const totem = spawnShamanUnit(host, script, 't3_totem', scheduled);
    if (totem) totem.pyramidTotemPulseAtSec = host.elapsedSec + T3_TOTEM.every;
  }
  for (const totem of totems) {
    if (totem.pyramidTotemPulseAtSec === undefined || host.elapsedSec < totem.pyramidTotemPulseAtSec) continue;
    totem.pyramidTotemPulseAtSec = host.elapsedSec + T3_TOTEM.every;
    for (const monster of host.monsters) {
      if (monster.dead || monster.isT3Unit) continue;
      monster.statuses.totemArmorMs = Math.max(monster.statuses.totemArmorMs, T3_TOTEM.secs * 1000);
      recomputeMonsterT3Damage(monster);
    }
    host.emitFx(totem.x, totem.y, 220, 'fx_t3_totem', 600);
  }
}

/** 依關卡時間建立詞綴單位並沿用精英與頭目控制器。 */
function spawnShamanUnit(
  host: SpawnTickHost, script: ResolvedStageScript, defId: 't3_caster' | 't3_totem', scheduled: number,
): RuntimeMonster | undefined {
  const candidate = pickSpawnPoint(host.playerX, host.playerY, host.bounds, 1100, 1500, host.rng);
  const { isWalkable, width, height } = host.bounds;
  const point = isWalkable ? nearestWalkablePoint(isWalkable, width, height, candidate.x, candidate.y) : candidate;
  if (isWalkable && !isWalkable(point.x, point.y)) return;
  const unit = createRuntimeMonster({
    id: host.nextMonsterId(), defId, ...point, elapsedSec: host.elapsedSec,
    difficulty: host.difficulty, stageTier: script.stageTier, gemExpMult: script.gemExpMult, elite: true, isT3Unit: true,
  });
  if (!unit) return;
  const finalMinute = Math.max(2, Math.ceil(script.runLengthSec / 60) - 1);
  const progress = Math.min(1, (scheduled / 60 - 1) / (finalMinute - 1));
  unit.hp = unit.maxHp = Math.round(20_000 + (1_100_000 - 20_000) * progress);
  host.addMonster(unit);
  host.onAnnounce?.('¡{name} ha aparecido!', { name: unit.def.announcementNameKey ?? unit.def.name });
  return unit;
}

/**
 * 同組頭目被擊殺時，狂暴其餘存活同組頭目（對齊 `main-B5fPZH1M.js` `Co.killEnemy` `@636280` 與 `BossBrain.enrage` `@403887`）：
 * - 移速 ×1.2、傷害 ×1.25（疊乘）
 * - 若群組屬於 `JF`（`festival`），呼叫 `bossBrains.enrage`：`bossBrainHaste = Math.min(haste, 0.55)` 並回傳 `brainEnraged: true`
 */
export function enrageSiblingGroupBosses(
  deadBoss: RuntimeMonster,
  allMonsters: readonly RuntimeMonster[],
): readonly { readonly monster: RuntimeMonster; readonly brainEnraged: boolean }[] {
  const group = deadBoss.def.group;
  if (!group) return [];
  const results: { readonly monster: RuntimeMonster; readonly brainEnraged: boolean }[] = [];
  for (const sibling of allMonsters) {
    if (sibling === deadBoss || sibling.dead) continue;
    if (sibling.tier !== MonsterTier.Mini && sibling.tier !== MonsterTier.Mvp) continue;
    if (sibling.def.group !== group) continue;
    sibling.speedMult *= GROUP_BOSS_ENRAGE_SPEED_MULT;
    sibling.baseDamage = Math.max(1, Math.round(sibling.baseDamage * GROUP_BOSS_ENRAGE_DAMAGE_MULT));
    recomputeMonsterT3Damage(sibling);
    const wasBrainEnraged = sibling.enraged && sibling.bossBrainHaste <= BOSS_BRAIN_ENRAGE_HASTE;
    sibling.enraged = true;
    const brainEnraged = !wasBrainEnraged && BOSS_BRAIN_ENRAGE_GROUPS.has(group);
    if (brainEnraged) {
      sibling.bossBrainHaste = Math.min(sibling.bossBrainHaste, BOSS_BRAIN_ENRAGE_HASTE);
    }
    results.push({ monster: sibling, brainEnraged });
  }
  return results;
}

/** 重新計算受 Tier 3 revenge / totem 增益影響的怪物傷害（對齊 main `Tp(a)`） */
export function recomputeMonsterT3Damage(m: RuntimeMonster): void {
  const revMult = m.statuses.revengeMs > 0 ? 1 + T3_REVENGE.buff : 1;
  const totMult = m.statuses.totemArmorMs > 0 ? 1 + T3_TOTEM.buff : 1;
  m.damage = Math.max(1, Math.round(m.baseDamage * revMult * totMult));
}

/** 觸發 Tier 3 復仇（revenge）死亡擴散（對齊 main `Sz.onDeath`） */
export function triggerTier3Revenge(
  deadMonster: RuntimeMonster,
  allMonsters: readonly RuntimeMonster[],
  difficulty: DifficultyConfig,
  stageTier: StageTier,
  rng: () => number,
): number {
  if (stageTier < 3 || difficulty.revenge !== 1) return 0;
  if (deadMonster.tier !== MonsterTier.Normal || deadMonster.isT3Unit) return 0;
  if (rng() >= T3_REVENGE.chance) return 0;

  const rSq = T3_REVENGE.radius * T3_REVENGE.radius;
  let buffed = 0;
  for (const other of allMonsters) {
    if (other.dead || other.id === deadMonster.id || other.isT3Unit) continue;
    const dx = other.x - deadMonster.x;
    const dy = other.y - deadMonster.y;
    if (dx * dx + dy * dy <= rSq) {
      other.hp = Math.min(other.maxHp, other.hp + Math.round(other.maxHp * T3_REVENGE.heal));
      other.statuses.revengeMs = Math.max(other.statuses.revengeMs, T3_REVENGE.secs * 1000);
      recomputeMonsterT3Damage(other);
      buffed += 1;
    }
  }
  return buffed;
}

/** 提供怪物追蹤、攻擊判定與落點演出的當步狀態。 */
export interface MonsterUpdateHost {
  readonly dtSec: number;
  readonly dtMs: number;
  readonly playerX: number;
  readonly playerY: number;
  readonly playerDead: boolean;
  readonly bounds: BattleMapBounds;
  readonly difficulty: DifficultyConfig;
  readonly poisonSlow: number;
  readonly navigation?: MonsterChaseNavigation;
  readonly nowMs?: number;
  readonly rng: () => number;
  updateBossAttack?(monster: RuntimeMonster): boolean;
  isBossObject?(monster: RuntimeMonster): boolean;
  getDecoy?(monster: RuntimeMonster): { readonly x: number; readonly y: number; readonly speed: number } | undefined;
  onDecoyHit?(monster: RuntimeMonster): void;
  onMonsterMeleeHit(monster: RuntimeMonster): void;
  onMonsterRangedHit(monster: RuntimeMonster, x: number, y: number, radius: number, damage: number): void;
  emitRangedSound?(sound: string): void;
  onMonsterShootArrow(
    monster: RuntimeMonster,
    targetX: number,
    targetY: number,
    speed: number,
    range: number,
    fx: string,
  ): void;
  emitGroundImpact(x: number, y: number, radius: number, fx: string): void;
}

/** 原作 mJ.setState 的怪物動作長度。 */
export const MONSTER_ATTACK_ANIMATION_MS = 450;
export const MONSTER_HURT_ANIMATION_MS = 220;

// 使用原作精靈 attack 動作的第一個音效。原作找不到音檔時略過播放。
// 狗妖與哥布林弓箭手的 attack_bow2／attack_bow1 未收錄。
export const RANGED_ATTACK_SOUNDS: Readonly<Record<string, string>> = {
  mandragora: 'mandragora_attack',
  hydra: 'hydra_attack',
  tide_hydra: 'hydra_attack',
  tide_tentacle: 'kraken_leg_attack',
  penomena: 'hydra_attack',
  kraken_leg: 'kraken_leg_attack',
  greatest_general: 'greatest_general_attack',
  skel_archer: 'skel_archer_attack',
  stone_shooter: 'stone_shooter_attack',
  flora: 'flora_damage',
};

/** 推進怪物移動、分離碰撞、近戰攻擊與遠程預警（對齊 `Co.updateEnemies`） */
export function updateMonstersMovementAndAttacks(
  monsters: readonly RuntimeMonster[],
  host: MonsterUpdateHost,
): void {
  const { dtSec, dtMs, playerX, playerY, playerDead, bounds, difficulty, rng } = host;
  const knockDecay = 0.0005 ** dtSec;
  const player = { x: playerX, y: playerY };

  // 1. 輕量鄰近分離向量（避免怪物完全重疊成一點）
  const alive = monsters.filter((m) => !m.dead);
  const separationOrigins = bounds.isWalkable ? alive.map(({ x, y }) => ({ x, y })) : undefined;
  for (let i = 0; i < alive.length; i++) {
    const a = alive[i]!;
    for (let j = i + 1; j < alive.length; j++) {
      const b = alive[j]!;
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const minSep = (a.radius + b.radius) * 0.72;
      const dSq = dx * dx + dy * dy;
      if (dSq > 0 && dSq < minSep * minSep) {
        const d = Math.sqrt(dSq);
        const push = ((minSep - d) / minSep) * 40 * dtSec;
        const nx = dx / d;
        const ny = dy / d;
        a.x += nx * push;
        a.y += ny * push;
        b.x -= nx * push;
        b.y -= ny * push;
      }
    }
  }

  // 每隻怪物只解算一次分離位移。累積互推不能讓怪物跨越牆面。
  if (separationOrigins) {
    for (let i = 0; i < alive.length; i++) {
      const monster = alive[i]!;
      const origin = separationOrigins[i]!;
      if (origin.x === monster.x && origin.y === monster.y) continue;
      const point = sweepGroundMotion(bounds, origin, monster, true);
      monster.x = point.x;
      monster.y = point.y;
    }
  }

  // 2. 個別怪物移動、冷卻、攻擊與遠程預警
  for (const m of alive) {
    if (m.dead) continue;
    m.hitFlashMs = Math.max(0, m.hitFlashMs - dtMs);
    m.attackCooldownMs = Math.max(0, m.attackCooldownMs - dtMs);
    if (m.rangedAnimLeftMs) m.rangedAnimLeftMs = Math.max(0, m.rangedAnimLeftMs - dtMs);
    if (m.meleeAnimLeftMs) m.meleeAnimLeftMs = Math.max(0, m.meleeAnimLeftMs - dtMs);
    if (m.hurtAnimLeftMs) m.hurtAnimLeftMs = Math.max(0, m.hurtAnimLeftMs - dtMs);

    const rangedImpact = m.rangedImpact;
    if (rangedImpact) {
      rangedImpact.remainingMs -= dtMs;
      if (rangedImpact.remainingMs <= 0.001) {
        m.rangedImpact = undefined;
        if (!playerDead) host.onMonsterRangedHit(m, rangedImpact.x, rangedImpact.y, rangedImpact.radius, m.damage);
      }
    }

    // 地面預警結束時先顯示特效，攻擊命中另等 windup（睡眠或沉默期間中止遠程／技能詠唱）。
    if (m.telegraph) {
      if (m.statuses.sleepMs > 0 || m.statuses.silenceMs > 0) {
        m.telegraph = null;
      } else {
        m.telegraph.remainingMs -= dtMs;
        if (m.telegraph.remainingMs <= 0.001) {
          const tg = m.telegraph;
          m.telegraph = null;
          if (!playerDead) {
            if (tg.isArrow) {
              const audio = m.def.ranged?.substituteAudio;
              if (audio?.phase === 'release') host.emitRangedSound?.(audio.sound);
              host.onMonsterShootArrow(m, tg.x, tg.y, tg.arrowSpeed, (m.def.ranged?.range ?? 0) * 1.3, tg.fx);
            } else {
              host.emitGroundImpact(tg.x, tg.y, tg.radius, tg.fx);
              const remainingMs = tg.windupMs + tg.remainingMs;
              if (remainingMs > 0.001) {
                m.rangedImpact = { x: tg.x, y: tg.y, radius: tg.radius, remainingMs };
              } else {
                host.onMonsterRangedHit(m, tg.x, tg.y, tg.radius, m.damage);
              }
            }
          }
        }
      }
    }

    const shamanCaster = isShamanCaster(m);
    const hasBossAttacks = (m.tier !== MonsterTier.Normal || shamanCaster || isTideElite(m)) &&
      (bossAttackDefinitions(m.defId).length > 0 || bossPhaseDefinitions(m.defId).length > 0);
    if (hasBossAttacks && host.updateBossAttack?.(m)) {
      m.vx = 0;
      m.vy = 0;
      m.kx *= knockDecay;
      m.ky *= knockDecay;
      continue;
    }
    if (m.dead || shamanCaster || m.defId === 't3_totem' || host.isBossObject?.(m)) continue;

    const stopped =
      m.statuses.stunMs > 0 ||
      m.statuses.freezeMs > 0 ||
      m.statuses.petrifyMs > 0 ||
      m.statuses.sleepMs > 0 ||
      m.telegraph?.isArrow === true;
    const silenced = m.statuses.silenceMs > 0;

    const decoy = host.getDecoy?.(m);
    const target = decoy ?? player;
    if (bounds.isWalkable && !bounds.isWalkable(m.x, m.y)) {
      const point = host.navigation?.recover(m) ??
        nearestWalkablePoint(bounds.isWalkable, bounds.width, bounds.height, m.x, m.y);
      m.x = point.x;
      m.y = point.y;
    }
    const dx = target.x - m.x;
    const dy = target.y - m.y;
    const dist = Math.hypot(dx, dy) || 1;
    const blinded = m.statuses.blindMs > 0;
    let dirX = blinded ? Math.cos(m.statuses.blindAngle) : dx / dist;
    let dirY = blinded ? Math.sin(m.statuses.blindAngle) : dy / dist;

    // 計算有效移速（受緩速、中毒緩速、復仇加速與難度移速影響）
    let speed = stopped
      ? 0
      : m.def.speed *
        m.speedMult *
        MOVE_SPEED_SCALE *
        difficulty.speed *
        (decoy?.speed ?? 1) *
        (m.statuses.slowMs > 0 ? 1 - m.statuses.slowFactor : 1) *
        (m.statuses.curseMs > 0 ? 0.6 : 1) *
        (m.statuses.poisonMs > 0 ? Math.max(0.25, 1 - host.poisonSlow) : 1) *
        (m.statuses.revengeMs > 0 ? 1 + T3_REVENGE.buff : 1);

    const ranged = m.def.ranged;
    const inRangedHold = !silenced && ranged && !decoy && !blinded && !playerDead && dist < ranged.range * 0.85
      && hasWalkableLine(bounds.isWalkable, m.x, m.y, playerX, playerY, bounds.walkCells);
    if (inRangedHold) speed = 0;

    if (speed > 0 && !decoy && !blinded && !playerDead) {
      const waypoint = host.navigation?.nextPoint(m, target, host.nowMs ?? 0);
      if (waypoint) {
        const followX = waypoint.x - m.x;
        const followY = waypoint.y - m.y;
        const distance = Math.hypot(followX, followY);
        if (distance > 0) {
          dirX = followX / distance;
          dirY = followY / distance;
          speed = Math.min(speed, distance / dtSec);
        }
      }
    }

    const vx = dirX * speed + m.kx;
    const vy = dirY * speed + m.ky;
    const nextX = Math.max(24, Math.min(bounds.width - 24, m.x + vx * dtSec));
    const nextY = Math.max(24, Math.min(bounds.height - 24, m.y + vy * dtSec));
    const motion = sweepGroundMotion(bounds, m, { x: nextX, y: nextY }, true);
    m.vx = bounds.isWalkable && dtSec > 0 ? (motion.x - m.x) / dtSec : vx;
    m.vy = bounds.isWalkable && dtSec > 0 ? (motion.y - m.y) / dtSec : vy;
    m.x = motion.x;
    m.y = motion.y;

    m.kx *= knockDecay;
    m.ky *= knockDecay;
    // 保留追蹤方向。擊退速度與停止時的零速不應翻轉精靈。
    if (!stopped && !m.meleeAnimLeftMs && !m.rangedAnimLeftMs && !m.hurtAnimLeftMs &&
        (dirX !== 0 || dirY !== 0)) {
      m.facingX = dirX;
      m.facingY = dirY;
    }

    if (playerDead || stopped || blinded) continue;

    // 近戰接觸攻擊（對齊 `M < p.def.radius + 16 && p.attackCd <= 0`）
    if (!hasBossAttacks && m.damage > 0 && dist < m.radius + PLAYER_COLLISION_RADIUS && m.attackCooldownMs <= 0
      && hasWalkableLine(bounds.isWalkable, m.x, m.y, decoy?.x ?? playerX, decoy?.y ?? playerY, bounds.walkCells)) {
      m.attackCooldownMs = MONSTER_MELEE_COOLDOWN_SEC * 1000;
      m.meleeAnimLeftMs = MONSTER_ATTACK_ANIMATION_MS;
      if (decoy) host.onDecoyHit?.(m);
      else host.onMonsterMeleeHit(m);
      continue;
    }
    if (decoy) continue;

    // 遠程攻擊預警（對齊 `p.def.ranged`；沉默期間禁止發動遠程／投射物技能）
    if (!silenced && ranged && dist < ranged.range && dist >= m.radius + PLAYER_COLLISION_RADIUS && m.attackCooldownMs <= 0
      && hasWalkableLine(bounds.isWalkable, m.x, m.y, playerX, playerY, bounds.walkCells)) {
      m.attackCooldownMs = Math.round(ranged.cd * (0.85 + rng() * 0.3) * 1000);
      m.rangedAnimLeftMs = MONSTER_ATTACK_ANIMATION_MS;
      const audio = ranged.substituteAudio;
      const sound = audio ? (audio.phase === 'windup' ? audio.sound : undefined) : RANGED_ATTACK_SOUNDS[m.defId];
      if (sound) host.emitRangedSound?.(sound);
      const totalMs = Math.max(200, Math.round((ranged.arrow ? ranged.windup : ranged.warn) * 1000));
      m.telegraph = {
        kind: ranged.arrow ? 'arrow' : 'aoe',
        x: playerX,
        y: playerY,
        radius: ranged.radius,
        remainingMs: totalMs,
        totalMs,
        fx: ranged.fx,
        isArrow: Boolean(ranged.arrow),
        arrowSpeed: ranged.arrow ?? 360,
        windupMs: ranged.windup * 1000,
      };
    }
  }
}
