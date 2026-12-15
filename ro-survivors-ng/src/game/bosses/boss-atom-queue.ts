import { MAX_BOSS_TASKS } from '../monsters/boss-action-budget';
import {
  fallingProjectileSchema, flightSchema, groundZoneSchema, hatchSchema, leadImpactSchema, poisonSchema, splashSchema,
  hitStatusSchema, knockbackSchema, trailEffectSchema,
  bossSoundSchema, centerEffectSchema, damageZoneSchema, impactShakeSchema, lineEffectSchema, pointEffectSchema,
} from '../monsters/boss-area-effects';
import { z } from 'zod';
import type { BattleBossTrace, BattleBossTraceArea } from './telegraph';
import type { CircleArea, Impact, PersistentArea, Point } from './cast';
import { festivalCueSchema, festivalJobSchema } from '../modes/festival/festival-encounter-queue';
import { koboldCueSchema, koboldJobSchema } from './kobold-encounter-queue';
import { goblinCueSchema, goblinJobSchema } from './goblin-encounter-queue';
import { visionSchema } from '../monsters/boss-strokes';
import { strokeTasks } from './stroke-queue';
import { pyramidCueSchema } from './pyramid-encounter-queue';

const number = z.number();
const handle = z.number().int().positive();
const time = number.nonnegative();
const point = { x: number, y: number };
const pointSchema = z.strictObject(point);
// 每筆待續工作保存施放時鎖定的座標。佇列移除工作時也會釋放這份狀態。
const continuation = z.strictObject({
  programId: z.string().min(1), timelineId: z.string().min(1), nodeId: z.string().min(1),
  target: pointSchema,
});
/** 解析已保存的預警與場地腳本使用的區域。 */
export const bossAtomAreaSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('circle'), ...point, radius: number.positive() }),
  z.strictObject({ kind: z.literal('cone'), ...point, angle: number, halfAngle: number.positive(), radius: number.positive() }),
  z.strictObject({ kind: z.literal('line'), ...point, angle: number, radius: number.nonnegative(), width: number.positive() }),
  z.strictObject({ kind: z.literal('ring'), ...point, radius: number.positive(), innerRadius: number.nonnegative(),
    gap: z.strictObject({ angle: number, width: number.positive() }).optional() }),
]);
const fx = z.enum([
  'tail', 'thunder', 'surf', 'surfSecondary', 'sword', 'ghostLine', 'quietSlash', 'shadowCone', 'safe',
  'blazeCone', 'moonHit', 'emberFirst', 'emberNext', 'plainSlash', 'ringWave',
  'holy', 'jelly', 'sound', 'dust', 'silentDust', 'dustCharge', 'darkSmoke',
  'streakCharge', 'flyShadow', 'flyGust', 'eggPoison', 'shamanLead', 'shamanArea', 'shamanLine',
  'gold', 'dark', 'pyramid',
  'bubbleSpray', 'waterJump', 'poisonFog', 'poisonFogLead',
  'groundCharge', 'waterRing', 'waterHit', 'goldExcavate',
  'tideWater', 'tideSweep', 'tideSurge', 'tideLordWave', 'tideLordSurge', 'tidePillar',
  'coldBolt', 'frostNova', 'stormVortex', 'frostGust', 'windCutter', 'pyramidRings',
  'throneArrows', 'goblinHammer', 'crackerLine', 'crackerGridLead', 'peach', 'peachQuiet', 'peachLine', 'peachShade',
  'wood', 'woodQuiet', 'woodQuake', 'woodLine', 'fallingWood', 'mochiQuake', 'mochiQuakeLead', 'flour',
  'koboldSlash', 'chargeLine', 'koboldT3', 'koboldT3Line', 'flourQuiet', 'cakeRain', 'inkEyes', 'quiet', 'burrowStart', 'rose', 'roseQuake', 'roseFlood', 'roseQuiet', 'lotusLead', 'jadeLine',
  'tentacleLead', 'tentacle', 'krakenCross', 'krakenOuter', 'krakenInner', 'inkCloudLead', 'inkCloud', 'lakeVortex', 'abyssVortex',
]);

/** 預警及命中共用的效果識別。 */
export type BossAtomFx = z.infer<typeof fx>;

// 將施放者的招式來源保留到延遲命中。舊快照可以省略。
const task = { at: time, handle, skillKey: z.string().min(1).optional() };
const chargeTrail = z.discriminatedUnion('material', [
  z.strictObject({ material: z.enum(['water', 'gold', 'dark']) }),
  z.strictObject({ material: z.enum(['fire', 'acid', 'shadow']), durationMs: time.positive(), multiplier: time }),
]);
const spray = z.strictObject({ durationMs: time.positive(), bubbles: handle.max(64), last: z.boolean() });
const warning = { area: bossAtomAreaSchema, multiplier: number.nonnegative(), fx, pose: z.boolean(), fireMs: time.optional(),
  clearGuard: z.literal(true).optional(), impactShake: impactShakeSchema.optional(),
  pointEffect: z.strictObject({ fx: pointEffectSchema, points: z.array(pointSchema).min(1).max(16),
    radius: number.positive() }).nullable().optional(),
  pyramidCue: pyramidCueSchema.optional(), spray: spray.optional(),
  onHit: z.union([hitStatusSchema, knockbackSchema, poisonSchema]).optional(), zone: groundZoneSchema.optional(),
  vision: visionSchema.nullable().optional(),
  pushFallback: pointSchema.optional(), overlay: z.enum(['venom', 'wave']).optional(),
  splash: splashSchema.optional(), leadImpact: leadImpactSchema.optional(),
  dive: z.strictObject({ flight: flightSchema, fallback: pointSchema }).optional(),
  hatch: hatchSchema.extend({ egg: handle }).optional(),
  endpoint: pointSchema.optional(), endpointEffect: trailEffectSchema.optional(),
  requireWalkable: z.boolean().optional(), lineEffect: lineEffectSchema.optional(), damageZone: damageZoneSchema.optional(),
  surfaceMs: time.optional(), center: pointSchema.optional(),
  // null 表示資料明確停用演出。只有舊快照缺少欄位時才補回舊效果。
  centerEffect: centerEffectSchema.nullable().optional(), impactSound: bossSoundSchema.nullable().optional(),
  koboldCue: koboldCueSchema.optional(), goblinCue: goblinCueSchema.optional(), trueDamage: number.min(0).max(1).optional(),
  chargeTrail: z.strictObject({ trail: chargeTrail, last: z.boolean() }).optional(),
  cue: festivalCueSchema.optional(), shelters: z.array(pointSchema).max(4).optional(),
  dash: z.strictObject({ to: pointSchema, durationMs: time.positive(),
    trail: trailEffectSchema.extend({ count: handle.max(16) }).optional() }).optional(),
  pillarId: handle.optional(), oncePerHandle: z.literal(true).optional(), skipDamage: z.literal(true).optional(),
};
const blink = { fadeMs: time.optional(), fallback: pointSchema, radius: number.positive(), multiplier: time, windupMs: time, last: z.boolean(), fx: z.enum(['dark', 'darkSmoke']).optional() };
const queued = z.discriminatedUnion('type', [
  z.strictObject({ ...task, type: z.literal('aim'), onHit: hitStatusSchema.optional(), damageZone: damageZoneSchema.optional(), fallback: z.strictObject(point), dx: number, dy: number,
    radius: number.positive(), windupMs: time, multiplier: number.nonnegative(), trueDamage: time.max(1).optional(), fx: fx.optional() }),
  z.strictObject({ ...task, type: z.literal('bubbleWindup'), fallback: pointSchema, radius: time.positive(),
    halfAngle: time.positive(), windupMs: time, multiplier: time, spray }),
  z.strictObject({ ...task, type: z.literal('bubble'), from: pointSchema, to: pointSchema,
    radius: time.positive(), durationMs: time.positive() }),
  z.strictObject({ ...task, type: z.literal('jumpWindup'), fallback: pointSchema, radius: number.positive(),
    windupMs: time, multiplier: time, fx }),
  z.strictObject({ ...task, type: z.literal('dustCharge'), fallback: pointSchema, length: time.positive(),
    width: time.positive(), windupMs: time, multiplier: time, streak: z.literal(true).optional() }),
  z.strictObject({ ...task, type: z.literal('chargeWindup'), fallback: pointSchema, length: time.positive(),
    width: time.positive(), windupMs: time, multiplier: time, trail: chargeTrail, last: z.boolean() }),
  z.strictObject({ ...task, type: z.literal('dashWater'), radius: time.positive(), first: z.boolean() }),
  z.strictObject({ ...task, type: z.literal('dashColored'), radius: time.positive(),
    style: z.enum(['dark', 'gold']), first: z.boolean() }),
  z.strictObject({ ...task, type: z.literal('dashAcid'), shadow: z.literal(true).optional(), radius: time.positive(), durationMs: time.positive(), multiplier: time }),
  z.strictObject({ ...task, type: z.literal('dashFire'), radius: time.positive(), first: z.boolean(),
    fx: z.enum(['str_firehit1', 'str_firehit2', 'str_firehit3']),
    fireRadius: time.positive(), durationMs: time.positive(), multiplier: time }),
  z.strictObject({ ...task, type: z.literal('dashDust'), radius: time.positive(), first: z.boolean() }),
  z.strictObject({ ...task, type: z.literal('warn'), ...warning, windupMs: time }),
  z.strictObject({ ...task, type: z.literal('impact'), ...warning, warningId: handle, windupMs: time,
    counterOrigin: pointSchema.optional(),
    continuation: continuation.optional() }),
  z.strictObject({ ...task, type: z.literal('actionTimer'), continuation }),
  z.strictObject({ ...task, type: z.literal('finish') }),
  z.strictObject({ ...task, type: z.literal('pillarWatch'), pillarId: handle, warningId: handle, endsAt: time }),
  z.strictObject({ ...task, type: z.literal('pillarEnd'), pillarId: handle }),
  z.strictObject({ ...task, type: z.literal('pose') }),
  ...strokeTasks,
  z.strictObject({ ...task, type: z.literal('fixedCone'), angle: number, halfAngle: time.positive(),
    radius: time.positive(), windupMs: time, multiplier: time, onHit: poisonSchema, splash: splashSchema,
    impactSound: bossSoundSchema.optional() }),
  z.strictObject({ ...task, type: z.literal('trackLanding'), warningId: handle, elapsed: handle }),
  z.strictObject({ ...task, type: z.literal('poisonTick'), poison: poisonSchema }),
  z.strictObject({ ...task, type: z.literal('watchUnit'), unitId: handle, warningId: handle, endsAt: time,
    stepMs: handle, canceled: z.literal(true).optional() }),
  z.strictObject({ ...task, type: z.literal('fallingShot'), point: pointSchema, projectile: fallingProjectileSchema,
    last: z.boolean(), radius: time.positive(), windupMs: time, multiplier: time, trueDamage: time.max(1).optional(), fx }),
  z.strictObject({ ...task, type: z.literal('festival'), job: festivalJobSchema }),
  z.strictObject({ ...task, type: z.literal('kobold'), job: koboldJobSchema }),
  z.strictObject({ ...task, type: z.literal('goblin'), job: goblinJobSchema }),
  z.strictObject({ ...task, type: z.literal('dashStep'), to: pointSchema, durationMs: time.positive() }),
  z.strictObject({ ...task, type: z.literal('trailBurst'), effect: trailEffectSchema }),
  z.strictObject({ ...task, type: z.literal('knockback'), angle: number, elapsed: time.positive(), push: knockbackSchema })
    .refine(({ elapsed, push }) => elapsed <= push.durationMs && elapsed % push.stepMs === 0,
      '擊退的接續時間必須落在有效步驟。'),
  z.strictObject({ ...task, type: z.literal('vortex'), center: pointSchema, radius: number.positive(),
    durationMs: time.positive().optional(), innerRadius: time.optional(),
    speed: number.positive(), style: z.enum(['rose_vortex', 'vortex']) }),
  z.strictObject({ ...task, type: z.literal('hop'), to: pointSchema, durationMs: time.positive(), height: time }),
  z.strictObject({ ...task, type: z.literal('burrow'), durationMs: time, sinkMs: time.positive() }),
  z.strictObject({ ...task, type: z.literal('excavate'), fallback: pointSchema, radius: number.positive(),
    windupMs: time, multiplier: time, surfaceMs: time, gold: z.literal(true).optional() }),
  z.strictObject({ ...task, type: z.literal('goldDrop'), area: bossAtomAreaSchema }),
  z.strictObject({ ...task, type: z.literal('shadowIntro') }),
  z.strictObject({ ...task, type: z.literal('shadowSurface'), to: pointSchema, aim: pointSchema }),
  z.strictObject({ ...task, type: z.literal('shadowFade') }),
  z.strictObject({ ...task, type: z.literal('blinkStart'), ...blink }),
  z.strictObject({ ...task, type: z.literal('blinkLand'), ...blink }),
  z.strictObject({ ...task, type: z.literal('emberAim'), fallback: pointSchema, dx: number, dy: number,
    radius: number.positive(), windupMs: time, multiplier: time, fireMs: time, first: z.boolean(),
    offset: pointSchema, height: number, emberRadius: number }),
  z.strictObject({ ...task, type: z.literal('ember'), target: pointSchema, offset: pointSchema, height: number, radius: number, style: z.literal('shaman').optional() }),
  z.strictObject({ ...task, type: z.literal('blazeWindup'), fallback: pointSchema, radius: time.positive(),
    halfAngle: time.positive(), windupMs: time, multiplier: time }),
  z.strictObject({ ...task, type: z.literal('coneWindup'), onHit: z.union([hitStatusSchema, knockbackSchema]).optional(), fallback: pointSchema, radius: time.positive(),
    halfAngle: time.positive(), windupMs: time, multiplier: time, fx }),
  z.strictObject({ ...task, type: z.literal('zoneHit'), area: bossAtomAreaSchema, multiplier: time }),
  z.strictObject({ ...task, type: z.literal('zoneEnd'), zoneId: handle }),
]);

/** 等待推進的資料型工作。物件只在已接受的原子派工時建立。 */
export type BossAtomTask = z.infer<typeof queued>;
/** 接受時使用的場地與施放上下文。 */
export interface BossAtomHost {
  readonly fieldStageId?: string;
  /** 塔樓沒有野外場地 ID，但仍可掛接跨關卡活動。 */
  readonly endless?: boolean;
  readonly now: number;
  readonly source: Point;
  readonly target: Point;
  readonly lockedTarget: Point;
  readonly rng: () => number;
  readonly handle: number;
  readonly baseRadius: number;
  /** 以模擬時間啟動暫時攻速加成。 */
  frenzy(durationMs: number): void;
  /** 回復指定同伴的血量。 */
  healAlly(targets: readonly string[], radius: number, ratio: number): void;
  /** 在持續時間內以指定比例減少受傷。 */
  guard(durationMs: number, reduction: number): void;
  woodBurst(point: Point, radius: number, audible: boolean): void;
  holdPeer(): void;
  projectile(from: Point, to: Point, radius: number, durationMs: number, height: number, style: 'mochi' | 'peach', spin: number): void;
  goblinJump(to: Point, windupMs: number, radius: number, multiplier: number): void;
  formKobolds(heading: number): void;
  poseKobolds(): void;
  koboldCounter(durationMs: number): void;
  koboldLeader(kind: 'rally' | 'duel' | 'banner'): void;
  /** 在當次施放直接登記預警，回傳後續可取消的預警識別碼。 */
  warnNow(warning: Omit<Extract<BossAtomTask, { type: 'warn' }>, 'type' | 'at' | 'handle' | 'skillKey'>): number;
  /** 以施放時的首領座標為起點，保存可續玩的位移。 */
  move(to: Point, delayMs: number, durationMs: number, kind: 'jump' | 'dash'): void;
  /** 立即登記場地區域，保存各次傷害與清除時間。 */
  persist(area: CircleArea, durationMs: number, spec: PersistentArea): void;
  pose(at: number): void;
  face(target: Point): void;
  /** 只覆寫本次施放的數量，保留首領共用的召喚規格。 */
  summon(rng: () => number, minionId?: string, count?: number): void;
  announce(key: string): void;
  effect(point: Point, radius: number, impact: Impact): void;
  nextTrace(): number;
  trace(id: number, style: BattleBossTrace['style'], areas: readonly BattleBossTraceArea[]): void;
  walkable(point: Point): boolean;
  safe(point: Point): Point;
  /** 依失去的生命值計算零至三級的受傷階段。 */
  woundStages(): number;
  /** 在可通行位置生成可攻擊的孵化物件。生命值以施放者的最大生命值為基準。 */
  spawnEgg(point: Point, defId: string, hpRatio: number): (Point & { readonly id: number }) | undefined;
  groundDistance(origin: Point, angle: number, length: number): number;
  lockFor(durationMs: number): void;
  /** 以當前首領為基準建立可被獨立處理的場地物件。 */
  spawnEncounterObject(defId: string, point: Point): number | undefined;
  rememberRandom(): void;
  enqueue(task: BossAtomTask): void;
}

/** 可保存的警示與工作同時記錄，以便還原時沿用預警 ID 及到期順序。 */
export const bossAtomQueueSchema = z.array(queued).max(MAX_BOSS_TASKS);

/** 在到期時間後插入工作。同時刻依原登記次序結算。 */
export function enqueueBossAtom(queue: BossAtomTask[], next: BossAtomTask): void {
  let i = queue.length;
  while (i > 0 && queue[i - 1]!.at > next.at) i--;
  if (i === queue.length) queue.push(next);
  else queue.splice(i, 0, next);
}
