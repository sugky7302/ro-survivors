import { isShamanCaster, type MutableTelegraph, type RuntimeMonster } from './runtime-monster';
import { MONSTER_ATTACK_ANIMATION_MS, MONSTER_HURT_ANIMATION_MS } from './monster-movement';
export { isShamanCaster, type MutableTelegraph, type RuntimeMonster } from './runtime-monster';
export {
  type MonsterUpdateHost, MONSTER_ATTACK_ANIMATION_MS, MONSTER_HURT_ANIMATION_MS,
  RANGED_ATTACK_SOUNDS, updateMonstersMovementAndAttacks,
} from './monster-movement';
import { advanceFieldRoute, easeFieldBoss, fieldEaseFor, FIELD_ELITES, FIELD_MVP_SEC, type FieldRoute } from '../stages/first-expedition';
import { connectedWalkablePoints, nearestWalkablePoint } from '@engine';
import { countTier3Modifiers, scaleByTier3Modifiers } from '../difficulty/difficulty.rules';
import type { DifficultyConfig } from '../difficulty/difficulty.types';
import { ELITE_MULTIPLIERS, getMonster } from '../monsters/monsters.rules';
import { curveHpRatio } from '../monsters/monster-level.rules';
import { bossAttackRate, MonsterTier } from '../monsters/monster.constants';
import type { MonsterDef } from '../monsters/monsters.schema';
import { getSpecialStageById, getStageById, listSpecialStageBosses } from '../stages/stage.rules';
import { currentHuntStage, STAGES } from '../stages/stages.catalog';
import type {
  StageBossSpawn, StageDefinition, StageRamp, StageTier, StageWaveDefinition,
} from '../stages/stages.schema';
import { resolveStageStory, stageRegistry } from '../stages/gameplay-registry';
import { enrageFestivalBossBrain, festivalReplacesMvpClock, tickFestivalRare, type FestivalRare } from '../modes/festival';
import { DEFAULT_ELITE_INTERVAL_SEC, DEFAULT_HORDE_INTERVAL_SEC, DEFAULT_HP_GROWTH_SEC, HORDE_ANNOUNCE_MS, HORDE_SPEED_MULT, MVP_TIMED_WINDOW_SEC, NON_ENDLESS_HP_FACTOR, SPAWN_WARMUP_MIN_RATIO, SPAWN_WARMUP_SEC, T3_BOSS_UP, T3_REVENGE, T3_TOTEM } from '../combat/battle-constants';
import type { BattleAttackTelegraph } from '../bosses/telegraph';
import type { BattleEvent } from '../events/battle-event';
import type { BattleMapBounds } from '../runtime/battle-input';
import type { BattleMonsterState } from '../monsters/monster-state';
import { createEmptyMonsterStatuses, toPublicMonsterStatuses } from '../combat/damage-pipeline';

/** 關卡解析後的戰鬥排程資料 */
export interface ResolvedStageScript {
  /** 1.4.0 難度基準與原有 HP、傷害滑桿相乘。 */
  readonly baseMobScale?: number;
  /** 通關後依角色等級調整的血量、傷害倍率與經驗懲罰用等級（動態等級）。 */
  readonly dynamicLevel?: { readonly hp: number; readonly damage: number; readonly mobLevel: number; readonly exp?: number; readonly curveHp?: boolean };
  readonly stageId: string;
  readonly mapId: string;
  readonly mvpCell?: StageDefinition['mvpCell'];
  readonly spawnCell?: StageDefinition['spawnCell'];
  readonly stageTier: StageTier;
  readonly runLengthSec: number;
  readonly mvpTimeSec: number;
  readonly mobLevel?: number;
  /** 擊殺結算時覆寫此區的魔物等級，不改變共用魔物戰鬥數值。 */
  readonly mobLevels?: Readonly<Record<string, number>>;
  readonly jobCap?: number;
  readonly jobExpMult?: number;
  readonly charExpMult: number;
  readonly gemExpMult: number;
  readonly isSeason: boolean;
  /** 新局套用原作的怪物縮放（`g.damage` 爬升、`mobHp`、`mobAtk`）；舊續玩與舊重播為 false。 */
  readonly monsterScalingRules?: boolean;
  /** 啟用逐關爬升、原作取整及最終頭目登場規則。 */
  readonly stageRampRules?: boolean;
  /** 怪物等級規則局：第一關不套用新手減壓。 */
  readonly monsterLevelRules?: boolean;
  /** 怪物等級規則局的狩獵難度名稱（普通到 hell6）。有值時血量與傷害滑桿改由等級加成取代。 */
  readonly levelDifficulty?: string;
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
  /** 斐揚森林新版狩獵在普通波次中分流魔菇。 */
  readonly payonMossLantern?: true;
  /** 各波次普通怪物的平均血量、傷害與經驗，供 `mixPool` 模式的縮放（原作 `waveRef`）。 */
  readonly waveRefs?: readonly { readonly hp: number; readonly damage: number; readonly exp: number }[];
  readonly eliteMonsterId?: string;
}

export const T3_CASTER_INTERVAL_SEC = 120;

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

/** 波次生成器執行期狀態 */
export interface WaveSpawnerState {
  fieldRoute?: FieldRoute;
  readonly script: ResolvedStageScript;
  spawnAcc: number;
  escortStarted?: boolean;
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
  stageRampRules = false, arenaChallengeRules = false, nativeEncounterRules = false, huntVersion?: 1 | 2,
): ResolvedStageScript {
  const original = getStageById(stageId, expandedContent);
  const stage = original && huntVersion === 2 ? currentHuntStage(original) : original;
  const special = stage ? undefined : getSpecialStageById(stageId);
  const definition = stage ?? special;
  const scaling = stage ?? (stageRampRules ? special : undefined);
  const jobCap = stage?.jobCap ?? special?.jobCap
    ?? (special && STAGES.find((entry) => entry.story === stageId)?.jobCap);

  const mapId = stage?.map ?? special?.map ?? 'prontera';
  const stageTier: StageTier = definition?.tier ?? 1;
  const runLengthSec = stage?.runLength ?? special?.runLength ?? 900;
  const charExpMult = stage?.charExp ?? special?.charExp ?? 1;
  const gemExpMult = stage?.gemExp ?? special?.gemExp ?? 1;
  const isSeason = Boolean(stage?.season ?? special?.season);
  const isArena = stageId === 'mvp_arena' || Boolean((special as { readonly arena?: boolean } | undefined)?.arena);
  const useArenaChallenges = arenaChallengeRules && stageId === 'mvp_arena';

  const rawMonsters = stage?.monsters ?? special?.monsters ?? ['poring', 'lunatic', 'fabre'];
  const defaultPool = rawMonsters.length > 0 ? rawMonsters : ['poring'];

  // 1.4 的原作遭遇：迷宮與獸人村改抽原生物種組合。舊續玩與重播沒有旗標時維持既有波次。
  const stageModule = stageRegistry.resolve(stageId);
  const nativeWaves = nativeEncounterRules && (!stageModule || stageModule.spawning?.nativeEncounterWaves)
    ? stage?.nativeWaves : undefined;
  const waves: readonly StageWaveDefinition[] =
    (nativeWaves && nativeWaves.length > 0 ? nativeWaves
      : stage?.waves && stage.waves.length > 0 ? stage.waves : special?.waves) ?? [
      { from: 0, to: runLengthSec, pool: defaultPool, perSecond: 1.5, maxAlive: 50 },
    ];

  // 原作 `Co`：非故事、非無盡且有多個波次時，整關怪物池取聯集，
  // 一般生成與獸潮都從聯集抽；波次池提供血量、傷害與結晶經驗基準。
  const isStoryStage = (Boolean(stage?.story) && stageId !== 'glast_heim') || Boolean(resolveStageStory(stageId));
  const mixPoolActive = mixPoolRules && !isStoryStage && stageId !== 'endless' && stageId !== 'ant_nest' && waves.length > 1;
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
    ...(stage?.mvpCell && { mvpCell: stage.mvpCell }),
    ...(definition?.spawnCell ? { spawnCell: definition.spawnCell } : {}),
    stageTier,
    runLengthSec,
    mvpTimeSec: stage?.mvpTime ?? MVP_TIMED_WINDOW_SEC,
    ...(huntVersion === 2 && stage?.huntEncounter && { mobLevels: stage.huntEncounter.mobLevels }),
    ...(stage?.mobLevels && { mobLevels: stage.mobLevels }),
    ...(stage?.mobLevel !== undefined ? { mobLevel: stage.mobLevel } : {}),
    ...(jobCap !== undefined && { jobCap }),
    ...(definition?.jobExp !== undefined && { jobExpMult: definition.jobExp }),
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
    ...(stageId === 'payon' && huntVersion === 2 && !mixPoolActive && { payonMossLantern: true as const }),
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
export function toPublicMonsterState(m: RuntimeMonster, nowMs = 0): BattleMonsterState {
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
    sprite: (m.enraged ? m.def.phaseSprite : undefined) ?? m.def.sprite ?? m.defId,
    tier: m.tier,
    elite: m.elite,
    enraged: m.enraged || !!m.tierFury,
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
  // 每步都要建立所有怪物的畫面狀態。僅在狂怒期間追加欄位，避免一般怪物逐隻展開物件。
  if ((m.frenzyUntilMs ?? 0) > nowMs) state.frenzyRate = bossAttackRate(m, nowMs);
  if (m.isT3Unit) state.isT3Unit = true;
  if (m.rangedAnimLeftMs) state.rangedAttackAnimMs = MONSTER_ATTACK_ANIMATION_MS - m.rangedAnimLeftMs;
  if (m.meleeAnimLeftMs) state.meleeAttackAnimMs = (m.def.bossMelee?.animationMs ?? MONSTER_ATTACK_ANIMATION_MS) - m.meleeAnimLeftMs;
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
  /** 只套用怪物等級倍率，不帶整份關卡腳本。首領與事件怪物用，避免連帶套用關卡層級倍率。 */
  readonly dynamicLevel?: ResolvedStageScript['dynamicLevel'];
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
  const dynamic = params.dynamicLevel ?? params.script?.dynamicLevel;
  // 等級規則局的預設難度改以怪物等級加成取代血量與傷害滑桿，避免重複放大。
  const sliderHp = params.script?.levelDifficulty ? 1 : params.difficulty.hp;
  const sliderDamage = params.script?.levelDifficulty ? 1 : params.difficulty.damage;
  // 怪物等級規則：血量依怪物等級曲線 × 體型 × 種族 × 階級算，不再沿用各關手寫血量。
  const curveHpMult = dynamic?.curveHp && def.hp > 0 ? curveHpRatio(def, dynamic.mobLevel) : 1;
  const mobHpMult = (exactSliders ? sliderHp : scaleByTier3Modifiers(sliderHp, t3Count)) * baseMobScale
    * (dynamic?.hp ?? 1) * curveHpMult;
  const mobDmgMult = (exactSliders ? sliderDamage : scaleByTier3Modifiers(sliderDamage, t3Count)) * baseMobScale
    * (dynamic?.damage ?? 1);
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
  const scaleMonster = script && stageRegistry.resolve(script.stageId)?.spawning?.scaleMonster;
  const monsterScaling = script?.monsterScalingRules === true;
  const stageHpMult = monsterScaling ? (script?.mobHpMult ?? 1) : 1;
  const stageDamageMult = monsterScaling ? (script?.mobAtkMult ?? 1) : 1;

  let hp: number;
  let dmg: number;
  let gemRamp = 1;
  const native = script?.stageRampRules && !isBoss && !scaleMonster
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
    if (monsterScaling && !isBoss && params.script && !scaleMonster) {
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
    if (!isBoss && script && scaleMonster) {
      const native = scaleMonster(def, script, params.elapsedSec, mobHpMult, mobDmgMult, params.elite);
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
  // 蟻卵不能因關卡傷害下限而獲得近戰攻擊。既有零傷害魔物仍沿用原作下限。
  const damage = def.id === 'ant_egg' ? 0 : dmg;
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
    exp: def.exp * (dynamic?.exp ?? 1),
    gemMult: gemRamp * params.gemExpMult * waveGemScale,
    hitFlashMs: 0,
    attackCooldownMs: 600,
    telegraph: null,
    statuses: createEmptyMonsterStatuses(),
    dead: false,
    bornAtSec: params.elapsedSec,
  };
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
  readonly escort?: boolean;
  /** 是否正處於勝利後 15 秒撿寶寬限期（寬限期內不觸發流星雨，對齊 `this.closeAt >= 0`）。 */
  readonly lootGraceActive?: boolean;
  readonly holdThroneSpawns?: boolean;
  /** 試玩可縮短普通怪進場距離，沿用波次上限與倍率。 */
  readonly ordinarySpawnRange?: readonly [number, number];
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

// 只在生成時調整一次。續玩直接還原已保存的速度、傷害與生命。
/** 將每場固定的強化套用至一隻新怪物，避開戰鬥亂數流。 */
function fieldEnhancement(monster: RuntimeMonster, roll: number): void {
  switch (roll % 3) {
    case 0:
      monster.speedMult *= 1.15;
      break;
    case 1:
      monster.damage = monster.baseDamage = Math.max(1, Math.round(monster.baseDamage * 1.1));
      break;
    case 2:
      monster.hp = monster.maxHp = Math.round(monster.maxHp * 1.1);
      break;
  }
}

/** 排程怪物不受一般怪物數量上限影響。獎勵一律在擊殺後留在地面。 */
function spawnFieldEncounters(state: WaveSpawnerState, host: SpawnTickHost, bounds: BattleMapBounds): void {
  const route = state.fieldRoute;
  if (!route) return;
  if (host.elapsedSec >= FIELD_MVP_SEC) delete route.altar;
  if (route.altar) {
    const { x, y } = route.altar;
    if (Math.hypot(x - host.playerX, y - host.playerY) <= 52) {
      const summoned = createRuntimeMonster({ x, y, id: host.nextMonsterId(), defId: 'toad',
        elapsedSec: host.elapsedSec, difficulty: host.difficulty, stageTier: state.script.stageTier,
        gemExpMult: state.script.gemExpMult, elite: false, dynamicLevel: state.script.dynamicLevel });
      if (summoned) {
        delete route.altar;
        host.addMonster(summoned);
        host.onBossAnnounce('toad', 'mini', x, y);
      }
    } else if (Math.floor(host.elapsedSec) !== Math.floor(host.elapsedSec - host.dtSec)) {
      host.emitFx(x, y, 52, 'fx_t3_totem', 1050);
    }
  }
  advanceFieldRoute(route, host.elapsedSec, (kind, at) => {
    if (kind === 'altar' && route.variation !== undefined) {
      const { x, y } = pickSpawnPoint(host.playerX, host.playerY, bounds, 100, 145, host.rng);
      route.altar = { x, y };
      host.emitFx(x, y, 52, 'fx_t3_totem', 1050);
      host.onAnnounce?.('battle.fieldAltar');
      return;
    }
    const count = Math.max(1, Math.round((kind === 'invasion' ? 12 : kind === 'pack' ? 3 : 1) * fieldEaseFor(state.script.monsterLevelRules).event));
    for (let i = 0; i < count; i++) {
      const pool = findCurrentWave(state.script, at).wave.pool;
      const defId = kind === 'altar' ? 'toad' : kind === 'guard' ? 'eclipse' : kind === 'mimic' ? 'mimic'
        : pool[Math.floor(host.rng() * pool.length)] ?? 'poring';
      const point = pickSpawnPoint(host.playerX, host.playerY, bounds, 300, 460, host.rng);
      const monster = createRuntimeMonster({
        ...point, id: host.nextMonsterId(), defId, elapsedSec: at, difficulty: host.difficulty,
        stageTier: state.script.stageTier, gemExpMult: state.script.gemExpMult,
        elite: kind === 'elite' || kind === 'pack', dynamicLevel: state.script.dynamicLevel,
      });
      if (!monster) continue;
      const ease = fieldEaseFor(state.script.monsterLevelRules);
      if (ease.mob !== 1) {
        monster.hp = monster.maxHp = Math.max(1, Math.round(monster.maxHp * ease.mob));
        monster.damage = monster.baseDamage = Math.max(1, Math.round(monster.baseDamage * ease.mob));
      }
      if (route.variation !== undefined && monster.elite) {
        if (at === FIELD_ELITES[0]) route.firstElite = monster.id;
        fieldEnhancement(monster, (route.variation ^ Math.imul(at + i, 2654435761)) >>> 0);
      }
      host.addMonster(monster);
      if (kind === 'altar' || kind === 'guard') host.onBossAnnounce(defId, 'mini', point.x, point.y);
    }
    state.nextEliteAtSec = FIELD_ELITES.find(time => time > at) ?? 900;
  });
}

/** 依原作 `clearMobs` 為登場前已存在的普通怪排定消失時間。 */
function scheduleMvpClear(state: WaveSpawnerState, host: SpawnTickHost): void {
  state.mvpClearUntilSec = host.elapsedSec + 1.2;
  for (const monster of host.monsters) {
    if (monster.dead || monster.tier !== MonsterTier.Normal || monster.mvpSummon || monster.mvpClearAtSec !== undefined) continue;
    monster.mvpClearAtSec = host.elapsedSec + host.rng() * 1.2;
  }
}

/** 推進單步波次生成、頭目排程、精英、獸潮、MVP 狂暴與 Tier 3 修飾詞（對齊 `Co.spawn`） */
export function tickWaveSpawner(state: WaveSpawnerState, host: SpawnTickHost): void {
  const { script } = state;
  const { elapsedSec, dtSec, difficulty, rng } = host;
  const { width, height, spawnX, spawnY, isWalkable } = host.bounds;
  const stage = stageRegistry.resolve(script.stageId);
  const stageSpawning = stage?.spawning;
  if (isWalkable && stageSpawning?.connectedToStart) {
    state.connectedSpawnable ??= connectedWalkablePoints(isWalkable, width, height, spawnX, spawnY);
  }
  const spawnBounds = state.connectedSpawnable
    ? { ...host.bounds, isWalkable: state.connectedSpawnable }
    : host.bounds;

  // 只在跨過 4:30 的模擬步驟抽一次，續玩後不重抽。
  if (script.stageId === 'gl_knt01' && elapsedSec >= 270 && elapsedSec - dtSec < 270 && rng() < 0.2) {
    const point = pickSpawnPoint(host.playerX, host.playerY, spawnBounds, 420, 620, rng);
    const alice = createRuntimeMonster({
      id: host.nextMonsterId(), defId: 'alice', ...point, elapsedSec, difficulty,
      stageTier: script.stageTier, gemExpMult: script.gemExpMult, script, elite: false,
    });
    if (alice) host.addMonster(alice);
  }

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

  if (state.fieldRoute) spawnFieldEncounters(state, host, spawnBounds);

  // 2. 頭目（Mini / MVP）排程登場
  const nextBoss = host.isStory ? undefined : script.bosses[state.nextBossIndex];
  if (nextBoss && elapsedSec >= nextBoss.t) {
    const clockDeferred = stage?.encounter?.deferredMvpClock?.bossId === nextBoss.id;
    const stagePoint = stageSpawning?.chooseBossSpawnPoint?.(
      nextBoss.id, script, host, spawnBounds,
    );
    const cell = state.nextBossIndex === script.bosses.length - 1 && script.mvpCell;
    const fixed = cell && { x: (cell[0] + 0.5) * 32, y: (cell[1] + 0.5) * 32 };
    let pt = stagePoint ?? (fixed || pickSpawnPoint(host.playerX, host.playerY, spawnBounds, 380, 520, rng));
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
      dynamicLevel: script.dynamicLevel,
    });
    if (boss) {
      if (state.fieldRoute && !state.script.monsterLevelRules) easeFieldBoss(boss);
      if (state.fieldRoute?.variation !== undefined && boss.tier === MonsterTier.Mvp) {
        fieldEnhancement(boss, state.fieldRoute.variation);
      }
      host.addMonster(boss);
      if (state.fieldRoute && boss.tier === MonsterTier.Mvp) {
        // 首領登場時清除仍存活的前段怪物，不走死亡及掉落流程。
        for (const previous of host.monsters) {
          if (previous.id !== boss.id) previous.dead = true;
        }
      }
      state.nextBossIndex += 1;
      const announceTier: 'mini' | 'mvp' = boss.tier === MonsterTier.Mvp ? 'mvp' : 'mini';
      host.onBossAnnounce(boss.defId, announceTier, boss.x, boss.y);

      // 特殊副本原本沒有最終 MVP 限時。追加的巴風特登場時也保留這項規則。
      if (!script.arenaChallengeRules && state.nextBossIndex >= script.bosses.length
        && boss.tier === MonsterTier.Mvp && !clockDeferred) {
        state.mvpEnrageAtSec = elapsedSec + script.mvpTimeSec;
        if (script.stageRampRules && !stageSpawning?.keepMobsForMvp) {
          scheduleMvpClear(state, host);
        }
      }
    }
  }

  if (!host.isStory) {
    if (tickFestivalRare(state, host, createRuntimeMonster) && script.stageRampRules) {
      scheduleMvpClear(state, host);
    }
    const modifierHost = stageSpawning?.tickTotems ? { ...host, bounds: spawnBounds } : host;
    if (script.stageTier >= 3 && difficulty.caster === 1) tickShamanCaster(state, modifierHost);
    if (stageSpawning?.tickTotems && difficulty.totem === 1) {
      stageSpawning.tickTotems(state, modifierHost, T3_CASTER_INTERVAL_SEC,
        (scheduled) => spawnShamanUnit(modifierHost, script, 't3_totem', scheduled), recomputeMonsterT3Damage);
    }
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
  const noDeadline = Boolean(stage?.encounter?.deferredMvpClock) || festivalReplacesMvpClock(state.festivalRare);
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
  if (state.mvpEnrageAtSec !== null || festivalReplacesMvpClock(state.festivalRare)) return;

  if (state.fieldRoute && elapsedSec >= FIELD_MVP_SEC) return;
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
    const hordeCount = Math.round(Math.min(120, 36 + elapsedSec / 8) * difficulty.count * (state.fieldRoute ? fieldEaseFor(script.monsterLevelRules).horde : 1));
    const ringRadius = 560;
    const originalCount = host.monsters.length;
    const selectHordePoint = stageSpawning?.prepareHordePoint?.(host, spawnBounds);
    for (let i = 0; i < hordeCount; i++) {
      let x: number;
      let y: number;
      if (selectHordePoint) {
        const point = selectHordePoint(i, hordeCount);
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
  if (host.escort && !state.escortStarted) {
    state.escortStarted = true;
    state.nextEliteAtSec = elapsedSec + 2;
    state.spawnAcc += 15;
  }
  const aliveCount = host.monsters.reduce((acc, m) => acc + (m.dead ? 0 : 1), 0);
  const warmup =
    elapsedSec < SPAWN_WARMUP_SEC
      ? SPAWN_WARMUP_MIN_RATIO + (1 - SPAWN_WARMUP_MIN_RATIO) * (elapsedSec / SPAWN_WARMUP_SEC)
      : 1;
  const fieldCount = state.fieldRoute ? fieldEaseFor(script.monsterLevelRules).count : 1;
  const effectiveMaxAlive = Math.max(1, Math.round(wave.maxAlive * difficulty.count * warmup * fieldCount));

  if (aliveCount < effectiveMaxAlive || (host.escort && state.spawnAcc >= 1)) {
    state.spawnAcc += dtSec * wave.perSecond * difficulty.count * warmup * fieldCount;
    while (state.spawnAcc >= 1) {
      state.spawnAcc -= 1;
      const roll = rng() * pool.length;
      const slot = Math.floor(roll);
      let defId = pool[slot] ?? 'poring';
      const isElite = !state.fieldRoute && (!host.isStory || host.escort === true) && elapsedSec >= state.nextEliteAtSec;
      if (isElite) {
        if (script.eliteMonsterId && pool.includes(script.eliteMonsterId)) defId = script.eliteMonsterId;
        state.nextEliteAtSec = host.escort ? elapsedSec + 10 : state.nextEliteAtSec + DEFAULT_ELITE_INTERVAL_SEC / eventsMult;
      } else if (script.payonMossLantern && !host.isStory && elapsedSec >= 30 && elapsedSec < 170
        && defId === 'spore' && roll - slot < 0.25) {
        // 只分走魔菇同一槽內的四分之一，保留生怪節奏、其他機率與亂數順序。
        defId = 'moss_lantern';
      }
      const [minDist, maxDist] = host.ordinarySpawnRange ?? [420, 620];
      const pt = pickSpawnPoint(host.playerX, host.playerY, spawnBounds, minDist, maxDist, rng);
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
  if (!stageSpawning?.tickTotems && script.stageTier >= 3 && difficulty.totem === 1) {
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

/** 原作 Sz.turns（main @406819）。逢偶數分鐘生成，普通關卡 MVP 出現後終止。 */
function tickShamanCaster(state: WaveSpawnerState, host: SpawnTickHost): void {
  const { script } = state;
  const mvpArrived = !stageRegistry.resolve(script.stageId)?.encounter?.deferredMvpClock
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
    difficulty: host.difficulty, stageTier: script.stageTier, gemExpMult: script.gemExpMult, elite: true, isT3Unit: true, dynamicLevel: script.dynamicLevel,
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
    const brainEnraged = enrageFestivalBossBrain(sibling, group);
    sibling.enraged = true;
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
