import { MAX_BOSS_PHASE_GUARD_MS } from './monster.constants';
import { formationAtoms } from './boss-formation';
import { seasonAtoms, STICKY_DURATION_MS, STICKY_INTERVAL_MS } from './boss-season';
import { siegeAtoms } from './boss-siege';
import { RESIDUE_INTERVAL_MS, STROKE_STEP_MS, strokeAtoms, strokePaths, visionSchema } from './boss-strokes';
import { expandedCatalog, nativeMonsters } from './monsters.catalog';
import { MAX_BOSS_TASKS } from './boss-action-budget';
import {
  fallingProjectileSchema, flightSchema, groundZoneSchema, hatchSchema, leadImpactSchema, poisonSchema, splashSchema,
  hitStatusSchema, knockbackSchema, persistentZoneSchema, trailEffectSchema,
  bossSoundSchema, centerEffectSchema, damageZoneSchema, impactShakeSchema, lineEffectSchema, pointEffectSchema,
} from './boss-area-effects';
import { acceptsTimelineEvent } from './boss-timeline';
import { actionNodeSchema } from '../combat/action-node-schema';
import {
  ActionTimeline, TimelineEvent, validateActionTree, type ActionNode, type BehaviorDecorator, type BehaviorNode,
} from '@engine';
import { z } from 'zod';

const id = z.string().regex(/^[A-Za-z][A-Za-z0-9_.-]*$/);
const ms = z.number().int().nonnegative();
const amount = z.number().nonnegative();
const count = z.number().int().min(1).max(16);
const positive = z.number().positive();

const ratio = amount.max(1);
const monsterIds = new Set([...nativeMonsters, ...expandedCatalog].map((entry) => entry.id));
const woundCount = { count, perWound: ms.max(4) };
const rainStyle = z.enum(['shamanLead', 'shamanArea', 'dust', 'waterRing']);
const patternDamage = {
  windupMs: ms, multiplier: amount, trueDamage: ratio.positive().optional(),
  style: z.enum(['pyramid', 'gold', 'quiet', 'waterRing', 'dust']),
};

const groundCharge = z.strictObject({ id, type: z.literal('GroundCharge'), length: positive, width: positive, windupMs: ms,
  multiplier: amount, count: count.optional(), gapMs: ms.optional(),
  trail: z.discriminatedUnion('material', [
    z.strictObject({ material: z.enum(['water', 'gold', 'dark']) }),
    z.strictObject({ material: z.enum(['fire', 'acid', 'shadow']), durationMs: ms.positive(), multiplier: amount }),
  ]),
});

const atom = z.discriminatedUnion('type', [
  z.strictObject({ id, type: z.literal('Frenzy'), durationMs: ms.positive() }),
  /** 治療附近受傷最重的同伴（含自己），只限指定魔物。每次回復最大血量的比例。 */
  z.strictObject({ id, type: z.literal('HealAlly'), targets: z.array(id).min(1).max(8), radius: positive, ratio: ratio.positive() }),
  z.strictObject({ id, type: z.literal('Pose') }),
  z.strictObject({ id, type: z.literal('Cone'), radius: positive, halfAngle: positive, windupMs: ms, multiplier: amount,
    immediate: z.boolean().optional(), onHit: z.union([knockbackSchema, hitStatusSchema]).optional(),
    style: z.enum(['water', 'slash', 'dark', 'sound', 'gold', 'windCutter', 'flyGust']).optional(), count: count.optional(), gapMs: ms.optional(),
    firstEffect: z.strictObject({ fx: pointEffectSchema, reach: ratio, minScale: positive, maxScale: positive })
      .refine((effect) => effect.minScale <= effect.maxScale, '特效最小比例不可超過最大比例。').optional() }),
  z.strictObject({ id, type: z.literal('FallingCircles'), count, radius: positive, windupMs: ms, intervalMs: ms,
    pose: z.boolean().optional(), lockedFallback: z.boolean().optional(), onHit: hitStatusSchema.optional(),
    minSpreadRatio: ratio.optional(), trueDamage: ratio.positive().optional(),
    spread: amount, multiplier: amount, damageZone: damageZoneSchema.optional(),
    style: z.enum(['thunder', 'holy', 'jelly', 'darkSmoke', 'waterRing', 'waterHit', 'dust', 'poisonFog', 'dark', 'inkCloud', 'coldBolt', 'frostGust', 'shamanLead', 'shamanArea']).optional(),
    leadStyle: z.enum(['inkCloudLead', 'poisonFogLead', 'shamanLead']).optional() })
    .refine((entry) => !entry.trueDamage || !entry.onHit, '真實傷害不能附加一般命中狀態。'),
  z.strictObject({ id, type: z.literal('RadialRows'), columns: count, rows: count, angleStep: amount,
    spacing: positive, radius: positive, intervalMs: ms, windupMs: ms, multiplier: amount,
    style: z.enum(['tentacle', 'waterRing', 'dust']), leadStyle: z.enum(['tentacleLead', 'waterRing', 'dust']).optional(),
    requireWalkable: z.boolean(), oncePerHandle: z.boolean() }),
  z.strictObject({ id, type: z.literal('RotatingLines'), count, length: positive, width: positive,
    gapMs: ms, windupMs: ms, multiplier: amount, style: z.enum(['krakenCross', 'waterRing', 'dust', 'ghostLine']),
    aimed: z.boolean().optional(), trueDamage: ratio.optional(),
    lineEffect: lineEffectSchema.optional() }),
  z.strictObject({ id, type: z.literal('Vortex'), radius: positive, innerRadius: amount,
    durationMs: ms.positive(), speed: positive, style: z.enum(['vortex', 'rose_vortex']) })
    .refine((entry) => entry.innerRadius < entry.radius, '牽引停止半徑必須小於漩渦半徑。'),
  z.strictObject({ id, type: z.literal('ConeWaves'), count, waves: count, radius: positive, windupMs: ms,
    multiplier: amount }),
  z.strictObject({ id, type: z.literal('Summon'), minionId: id.optional(), count: count.optional() }),
  z.strictObject({ id, type: z.literal('BubbleSpray'), count, gapMs: ms, durationMs: ms.positive(),
    bubbles: z.number().int().min(1).max(64), radius: positive, halfAngle: positive,
    windupMs: ms, multiplier: amount }),
  z.strictObject({ id, type: z.enum(['ThousandCuts', 'WanderingShadows', 'DrawSword', 'SpinningCross', 'WanderingSpirit']) }),
  z.strictObject({ id, type: z.literal('ShadowBlink'), fadeMs: amount.optional(), count, gapMs: ms, radius: positive, windupMs: ms, multiplier: amount,
    style: z.enum(['dark', 'darkSmoke']).optional() }),
  z.strictObject({ id, type: z.literal('EmberRain'), count, radius: positive, windupMs: ms.min(520), intervalMs: ms,
    spread: amount, multiplier: amount, fireMs: ms, ballSize: positive }),
  z.strictObject({ id, type: z.literal('BlazeCone'), radius: positive, halfAngle: positive, windupMs: ms, multiplier: amount, count: count.optional(), gapMs: ms.optional() }),
  z.strictObject({ id, type: z.literal('Circle'), radius: positive, windupMs: ms, multiplier: amount,
    style: z.enum(['holy', 'dust', 'sound', 'darkSmoke', 'waterRing', 'dark', 'abyssVortex', 'lakeVortex', 'quiet', 'frostNova', 'stormVortex', 'inkEyes']),
    vision: visionSchema.optional(),
    atTarget: z.boolean().optional(), immediate: z.boolean().optional(),
    onHit: hitStatusSchema.optional(), zone: persistentZoneSchema.optional(),
    pose: z.boolean().optional(), clearGuard: z.literal(true).optional(), effect: pointEffectSchema.optional(),
    shake: impactShakeSchema.optional() }),
  z.strictObject({ id, type: z.literal('Jump'), radius: positive, windupMs: ms, multiplier: amount,
    style: z.enum(['holy', 'dust', 'darkSmoke', 'blaze', 'wood', 'water']), count: count.optional(), gapMs: ms.optional() }),
  z.strictObject({ id, type: z.literal('DustCharge'), length: positive, width: positive, windupMs: ms,
    multiplier: amount, count: count.optional(), gapMs: ms.optional(), streak: z.literal(true).optional() }),
  groundCharge,
  z.strictObject({ id, type: z.literal('RingWaves'), radii: z.array(positive).min(1).max(16),
    innerRadius: amount.optional(), inward: z.boolean().optional(), style: z.enum(['ringWave', 'roseFlood', 'frostNova', 'pyramidRings']).optional(),
    pose: z.boolean().optional(), onHit: hitStatusSchema.optional(), effect: pointEffectSchema.optional(),
    trueDamage: ratio.positive().optional(),
    windupMs: ms, intervalMs: ms, multiplier: amount })
    .refine(({ radii, innerRadius }) => radii.every((radius, i) => radius > (radii[i - 1] ?? innerRadius ?? 0)),
      '各環外徑必須由內向外遞增。')
    .refine(({ trueDamage, onHit }) => trueDamage === undefined || !onHit,
      '真實傷害使用獨立的保護時間，不能附加一般命中狀態。'),
  z.strictObject({ id, type: z.literal('ConeSweep'), offsets: z.array(z.number()).min(1).max(16),
    randomReverse: z.boolean(), faceTarget: z.boolean(), radius: positive, halfAngle: positive.max(Math.PI),
    intervalMs: ms, windupMs: ms, windupStepMs: ms, multiplier: amount, style: z.enum(['rose', 'roseQuake', 'tail']) }),
  z.strictObject({ id, type: z.literal('ParallelLines'), angles: z.array(z.number()).min(1).max(16),
    lanes: count, spacing: positive, length: positive, width: positive, intervalMs: ms, laneGapMs: ms,
    windupMs: ms, multiplier: amount, style: z.enum(['jadeLine', 'ghostLine', 'quiet', 'shamanLine']),
    centered: z.boolean().optional(), sharedShift: z.boolean().optional(), trueDamage: ratio.positive().optional(), leadImpact: leadImpactSchema.optional(),
    centerEffect: centerEffectSchema.optional() }),
  z.strictObject({ id, type: z.literal('CircleRings'),
    rings: z.array(z.strictObject({ distance: positive, count })).min(1).max(16),
    radius: positive, intervalMs: ms, windupMs: ms, multiplier: amount, stagger: z.boolean(),
    style: z.enum(['roseQuiet', 'waterRing', 'dust']), leadStyle: z.enum(['lotusLead', 'waterRing', 'dust']).optional(),
    leadSound: bossSoundSchema.optional() }),
  z.strictObject({ id, type: z.literal('Announce'), key: z.string().regex(/^battle[.]announcement[.][A-Za-z0-9_]+$/) }),
  z.strictObject({ id, type: z.literal('PlaySound'), sound: bossSoundSchema }),
  z.strictObject({ id, type: z.literal('TrackingDive'), radius: positive, windupMs: ms.positive(),
    multiplier: amount, flight: flightSchema, shake: impactShakeSchema })
    .refine(({ flight: f, windupMs }) => windupMs % f.stepMs === 0 && windupMs / f.stepMs <= 256 &&
      Math.max(f.trackMs, f.climbMs) + f.descentMs <= windupMs, '追蹤和上升必須在下降前結束，飛行最多 256 步。'),
  z.strictObject({ id, type: z.literal('AlternatingCones'), ...woundCount, count: count.min(2),
    halfAngle: positive.max(Math.PI), radius: positive, spreadScale: positive, spreadSteps: positive,
    windupMs: ms, intervalMs: ms, recoveryMs: ms, multiplier: positive, splash: splashSchema,
    leadSound: bossSoundSchema, onHit: poisonSchema }),
  z.strictObject({ id, type: z.literal('CircleVolley'), ...woundCount, radius: positive, windupMs: ms,
    windupStepMs: ms, multiplier: amount, overlay: z.enum(['venom', 'wave']).optional(), zone: groundZoneSchema,
    layout: z.discriminatedUnion('kind', [
      z.strictObject({ kind: z.literal('row'), spacing: positive }),
      z.strictObject({ kind: z.literal('fan'), maxReach: positive, extraReach: amount, angleStep: positive }),
    ]) }),
  z.strictObject({ id, type: z.literal('Incubate'), ...woundCount, eggId: id, hpRatio: ratio.positive(),
    distance: positive, radius: positive, windupMs: ms.positive(), multiplier: amount, hatch: hatchSchema })
    .refine(({ eggId, hatch, windupMs }) => monsterIds.has(eggId) && monsterIds.has(hatch.minionId) &&
      hatch.stepMs <= windupMs && windupMs <= hatch.stepMs * 512, '孵化單位不存在或監看步數超過範圍。'),
  z.strictObject({ id, type: z.literal('SpiralRain'), count: count.min(2), intervalMs: ms, spread: amount,
    radius: positive, windupMs: ms, multiplier: amount, trueDamage: ratio.positive().optional(),
    projectile: fallingProjectileSchema, style: rainStyle, leadStyle: rainStyle })
    .refine(({ projectile, windupMs }) => projectile.delayMs + 520 === windupMs,
      '落物的固定飛行時間為 520 毫秒，抵達時必須結算預警。'),
  z.strictObject({ id, type: z.literal('Guard'), durationMs: ms.positive(), reduction: ratio }),
  z.strictObject({ id, type: z.literal('Checkerboard'), columns: count, rows: count, waves: count,
    spacing: positive.optional(), rowMajor: z.boolean().optional(), centerEffect: centerEffectSchema.optional(),
    cornerSound: bossSoundSchema.optional(), size: positive, intervalMs: ms, goldDropMs: ms.optional(), leadSound: bossSoundSchema.optional(),
    leadShake: impactShakeSchema.optional(), ...patternDamage })
    .refine((entry) => entry.columns * entry.rows > 1 && (entry.goldDropMs ?? 0) <= entry.windupMs,
      '棋盤至少需要兩格，落金不得晚於預警結算。'),
  z.strictObject({ id, type: z.literal('LinkedCircles'), count: count.min(2), distance: positive, radius: positive,
    width: positive, intervalMs: ms, effect: pointEffectSchema.optional(), ...patternDamage }),
  z.strictObject({ id, type: z.literal('SplitCone'), radius: positive, arc: positive.max(2 * Math.PI),
    gap: positive, margin: positive,
    effect: z.strictObject({ fx: pointEffectSchema, count, reach: ratio, scale: positive }).optional(),
    ...patternDamage, style: patternDamage.style.or(z.literal('koboldT3')), sweepCue: z.boolean().optional() })
    .refine((entry) => entry.gap + 2 * entry.margin <= entry.arc, '缺口與兩側保留角度不可超過扇形角度。'),
  z.strictObject({ id, type: z.literal('DeepTide'), attack: z.enum(['charge', 'lance', 'sweep', 'rings', 'lanes', 'doubleRing', 'pillars']) }),
  ...strokeAtoms,
  z.strictObject({ id, type: z.literal('SpringHops') }),
  z.strictObject({ id, type: z.literal('Excavate'), count, radius: positive, windupMs: ms, multiplier: amount, gold: z.literal(true).optional() }),
  ...formationAtoms,
  ...seasonAtoms,
  ...siegeAtoms,
  z.strictObject({ id, type: z.literal('ShamanChain'), count }),
  z.strictObject({ id, type: z.literal('FaceTarget') }),
  z.strictObject({ id, type: z.literal('Zone'), atTarget: z.boolean(), zone: persistentZoneSchema }),
  z.strictObject({ id, type: z.literal('Leap'), delayMs: ms, durationMs: ms.positive(), radius: positive,
    windupMs: ms, multiplier: amount, style: z.enum(['frostNova', 'waterRing', 'dust']), onHit: hitStatusSchema.optional() })
    .refine((entry) => entry.delayMs + entry.durationMs === entry.windupMs, '跳躍落地時間必須與預警結束時間相同。'),
  z.strictObject({ id, type: z.literal('LineDash'), length: positive, width: positive, durationMs: ms.positive(),
    windupMs: ms, multiplier: amount, onHit: hitStatusSchema.optional(),
    trail: trailEffectSchema.extend({ count }) }),
  z.strictObject({ id, type: z.literal('OrbitDash'), count: count.min(3), radius: positive, width: positive,
    approachMs: ms.positive(), stepMs: ms.positive(), multiplier: amount, zone: persistentZoneSchema.optional(),
    effects: z.array(trailEffectSchema.shape.fx).min(1).max(16), effectRadius: positive, leadSound: bossSoundSchema.optional() }),
  z.strictObject({ id, type: z.literal('FireMoon'), radius: positive, windupMs: ms, multiplier: amount }),
]);

const timelineStep = {
  id,
  after: z.strictObject({ nodeId: id, signal: z.enum(TimelineEvent) }).optional(),
};
const timelineAction = z.discriminatedUnion('type', [
  z.strictObject({ ...timelineStep, type: z.literal('Wait'), durationMs: ms }),
  z.strictObject({ ...timelineStep, type: z.literal('Pose') }),
  z.strictObject({ ...timelineStep, type: z.literal('FaceTarget') }),
  z.strictObject({
    ...timelineStep, type: z.literal('RingEffect'), count, distance: amount, radius: positive,
    fx: z.enum(['tentacle', 'waterRing', 'dust']),
  }),
  z.strictObject({
    ...timelineStep, type: z.literal('Telegraph'), radius: positive, innerRadius: amount.optional(),
    windupMs: ms, multiplier: amount, pose: z.boolean().optional(),
    fx: z.enum(['quiet', 'krakenOuter', 'krakenInner', 'waterRing', 'dust']).optional(),
  }).refine((entry) => entry.innerRadius === undefined || entry.innerRadius < entry.radius,
    '環形預警的內徑必須小於外徑。'),
]);

/** 以穩定的節點 ID 記錄每個工作可喚醒的後續動作。 */
export type BossTimelineStep = z.infer<typeof timelineAction>;

/** 每次變更接續點語意時須更換時間軸 ID，避免舊存檔執行不同的分支。 */
const bossTimelineSchema = z.strictObject({
  id, type: z.literal('Timeline'), steps: z.array(timelineAction).min(1).max(128),
}).superRefine(({ steps }, context) => {
  try {
    new ActionTimeline(steps, acceptsTimelineEvent);
  } catch (error) {
    context.addIssue({ code: 'custom', path: ['steps'], message: String(error) });
  }
});

const program = z.strictObject({
  id, nameKey: z.string().min(1), cooldownMs: ms, range: amount, huntCharge: groundCharge.optional(),
  minPhase: z.number().int().positive().max(16).optional(),
  summon: z.boolean().optional(), fieldOnly: z.boolean().optional(), fieldStageId: id.optional(),
  tier3: z.boolean().optional(), throneBusyMs: ms.optional(),
  sharedCooldown: z.strictObject({ id, durationMs: ms }).optional(),
  lockMs: ms, root: z.union([actionNodeSchema(atom), bossTimelineSchema]),
});
const phase = z.strictObject({
  nameKey: z.string().min(1), atHpRatio: amount.max(1), haste: positive.optional(),
  required: z.strictObject({ guardMs: ms.max(MAX_BOSS_PHASE_GUARD_MS) }).optional(),
  effect: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('program'), lockMs: ms, root: actionNodeSchema(atom) }),
    z.strictObject({ kind: z.literal('enrage'), lockMs: ms, damage: positive, speed: positive }),
    z.strictObject({ kind: z.literal('moonBell'), durationMs: ms, sealed: z.boolean() }),
  ]),
});

const invalidTreeMessage = '重複 ID、樹節點超限或招式參照無效。';

const condition = z.union([
  z.strictObject({ id, type: z.literal('Condition'), kind: z.literal('CanSelectAttack') }),
  z.strictObject({ id, type: z.literal('Condition'), kind: z.enum(['HpRatio', 'PlayerDistance', 'Phase']),
    op: z.enum(['lte', 'gte', 'eq']), value: amount }),
  z.strictObject({ id, type: z.literal('Condition'), kind: z.literal('MinionCount'), scope: z.enum(['field', 'owner']),
    op: z.enum(['lte', 'gte', 'eq']), value: ms }),
  z.strictObject({ id, type: z.literal('Condition'), kind: z.literal('PlayerStationary'), heldMs: ms }),
  z.strictObject({ id, type: z.literal('Condition'), kind: z.literal('Time'), from: z.enum(['run', 'floor', 'spawn', 'phase']),
    op: z.enum(['lte', 'gte', 'eq']), value: ms }),
]);
const join = z.enum(['scheduled', 'finished']);
const action = z.discriminatedUnion('kind', [
  z.strictObject({ id, type: z.literal('Action'), kind: z.literal('Cast'), attack: id, join: join.optional() }),
  z.strictObject({ id, type: z.literal('Action'), kind: z.literal('Atom'), atom, join: join.optional() }),
  z.strictObject({ id, type: z.literal('Action'), kind: z.literal('Wait'), durationMs: ms, holdMovement: z.boolean() }),
  z.strictObject({ id, type: z.literal('Action'), kind: z.literal('Move'), distance: z.number(), durationMs: ms }),
  z.strictObject({ id, type: z.literal('Action'), kind: z.literal('Hide'), durationMs: ms }),
  z.strictObject({ id, type: z.literal('Action'), kind: z.enum(['Summon', 'AdvancePhase']) }),
  z.strictObject({ id, type: z.literal('Action'), kind: z.literal('Script'), script: z.enum(['moonBell', 'goblinThrone', 'geffen']) }),
]);

/** 可由首領樹直接執行，或由技能程式組合及登記的原子。 */
export type BossAtom = z.infer<typeof atom>;
/** 經驗證的首領技能程式。 */
export type BossProgram = z.infer<typeof program>;
/** 按血量及模式進入的首領階段。 */
export type BossTreePhase = z.infer<typeof phase>;
/** 由場地提供的純查詢。 */
export type BossTreeCondition = z.infer<typeof condition>;
/** 由戰鬥頁提供的首領動作。 */
export type BossTreeAction = z.infer<typeof action>;
/** 沿用引擎裝飾節點，子樹只能包含首領契約允許的條件與動作。 */
export type BossTreeDecorator = BehaviorDecorator<BossTreeCondition, BossTreeAction>;

/** 依資料順序編排首領節點。索引同時決定續玩時的游標位置。 */
export type BossTreeNode = BehaviorNode<BossTreeCondition, BossTreeAction>;

/** 以巢狀 schema 驗證各節點的專用欄位。 */
const node: z.ZodType<BossTreeNode> = z.lazy(() => z.union([
  condition,
  action,
  z.strictObject({ id, type: z.literal('Selector'), policy: z.enum(['priority', 'uniformReady']),
    children: z.array(node).min(1).max(16) }),
  z.strictObject({ id, type: z.enum(['Sequence', 'Parallel']), children: z.array(node).min(1).max(16) }),
  z.strictObject({ id, type: z.literal('Decorator'), kind: z.literal('Cooldown'), child: node,
    durationMs: ms, startsOn: z.enum(['start', 'success']) }),
  z.strictObject({ id, type: z.literal('Decorator'), kind: z.literal('Repeat'), child: node,
    count: z.number().int().min(1).max(128), intervalMs: ms }),
  z.strictObject({ id, type: z.literal('Decorator'), kind: z.literal('Chance'), child: node, probability: amount.max(1) }),
  z.strictObject({ id, type: z.literal('Decorator'), kind: z.literal('Inverter'), child: node }),
  z.strictObject({ id, type: z.literal('Decorator'), kind: z.literal('TimeLimit'), child: node, durationMs: ms }),
  z.strictObject({ id, type: z.literal('Decorator'), kind: z.literal('Once'), scope: z.enum(['spawn', 'phase']), child: node }),
]));

/** 計入展開波次與延遲效果。由共用規則或其他模組計數的節點回傳空值。 */
function seasonWork(node: BossAtom): number | undefined {
  switch (node.type) {
    case 'ZigzagDash':
    case 'SpiralPairs':
    case 'OffsetLines': return node.count * 2;
    case 'AxisGrid': return node.waves.length * node.lanes;
    case 'RadialLines': return node.waves * node.count;
    case 'ShelteredCircle': return node.count + 1;
    case 'RingVolley': return node.maxCount;
    case 'SectorWaves': return node.waves * (node.sectors - 1);
    case 'ReboundLine': return 4;
    case 'StickyVolley': return node.count * (2 + Math.ceil(STICKY_DURATION_MS / STICKY_INTERVAL_MS));
    default: return undefined;
  }
}

/** 計算同步登記的工作量。先驗證節點深度，避免在此展開重複節點的所有副本。 */
function bossActionWork(node: BossProgramNode): number {
  if ('children' in node) return node.children.reduce((sum, child) => sum + bossActionWork(child), 0);
  // 首領的同步執行器固定傳入一次有效施放。
  if ('child' in node) return (node.count === 'effectiveCount' ? 1 : node.count) * bossActionWork(node.child);
  if ('trueDamage' in node && node.trueDamage !== undefined && node.multiplier !== 0) {
    throw new Error('指定真實傷害時，一般傷害倍率必須為零。');
  }
  const seasonal = seasonWork(node);
  if (seasonal !== undefined) return seasonal;
  if (node.type === 'SafeRingWaves' || node.type === 'CrossGuards') return node.count * 2;
  if (node.type === 'TriangleGap') return 5;
  if (node.type === 'PursuitSpin') return 3;
  if (node.type === 'ReturningBlades' || node.type === 'TrackingTrail') return node.count + 1;
  if (node.type === 'AlternatingQuadrants') return node.count * 3 + 1;
  if (node.type === 'GuardLanes') return node.count - 1;
  if (node.type === 'SpinningLine' || node.type === 'ThrownSnare' ||
      node.type === 'OrbitingArms' || node.type === 'ClosingSquare') return 2;
  if ('brush' in node || node.type === 'AimedStrokes') {
    if (node.type === 'RadialSummon' && !monsterIds.has(node.minionId)) throw new Error('召喚的怪物不存在。');
    const brush = node.type === 'AimedStrokes' ? node.curve.brush : node.brush;
    const strokes = node.type === 'PathPattern' ? strokePaths(node.pattern).length
      : node.type === 'WaveStrokes' ? node.maxLanes : node.count;
    const residue = brush.residueDamage > 0
      ? Math.max(0, Math.ceil((brush.lingerMs - STROKE_STEP_MS) / RESIDUE_INTERVAL_MS)) : 0;
    return strokes * (3 + residue);
  }
  if (node.type === 'TrackingDive') return 2;
  if (node.type === 'SpiralRain') return node.count * 2;
  if ('perWound' in node) {
    // 受傷階段最多三級。監看與毒傷每次只保留下一筆工作。
    const total = node.count + 3 * node.perWound;
    if (node.type === 'CircleVolley' && 'damage' in node.zone) {
      return total * (2 + Math.floor(node.zone.durationMs / node.zone.damage.intervalMs));
    }
    return total * 2;
  }
  if (node.type === 'OrbitDash') {
    const ticks = node.zone ? Math.floor(node.zone.durationMs / node.zone.damage.intervalMs) + 1 : 0;
    return node.count * (2 + ticks);
  }
  if ((node.type === 'Zone' || node.type === 'Circle') && node.zone) {
    return Math.floor(node.zone.durationMs / node.zone.damage.intervalMs) + 2;
  }
  if (node.type === 'LineDash') return 1 + node.trail.count;
  if (node.type === 'Checkerboard') {
    const tiles = Math.ceil(node.columns * node.rows * node.waves / 2);
    return tiles * (node.goldDropMs === undefined ? 1 : 2);
  }
  if (node.type === 'LinkedCircles' || node.type === 'ShamanChain') return node.count * 2 - 1;
  if (node.type === 'SplitCone') return 2;
  if (node.type === 'ConeSweep' || node.type === 'LineFan') return node.offsets.length;
  if (node.type === 'ParallelLines') return node.angles.length * node.lanes;
  if (node.type === 'CircleRings') return node.rings.reduce((sum, ring) => sum + ring.count, 0);
  if (node.type === 'RingWaves') return node.radii.length;
  if (node.type === 'RadialRows') return node.columns * node.rows;
  if (node.type === 'ConeWaves') return node.count * node.waves;
  // 其他葉節點至少登記一次。此處不計後續命中或專用場地腳本衍生的工作。
  return 'count' in node ? node.count ?? 1 : 1;
}

/** 累計同一次施放建立的物件。巢狀重複會共用同一份快照上限。 */
function expandedCount(node: BossProgramNode, measure: (atom: BossAtom) => number): number {
  if ('children' in node) return node.children.reduce((sum, child) => sum + expandedCount(child, measure), 0);
  if ('child' in node) return (node.count === 'effectiveCount' ? 1 : node.count) * expandedCount(node.child, measure);
  return measure(node);
}

/** 以所有落點都能建立持續區域的情況估算快照用量。 */
function zoneCount(node: BossAtom): number {
  if (node.type === 'StickyVolley' || node.type === 'EmberRain') return node.count;
  if (node.type === 'CircleVolley') return node.count + 3 * node.perWound;
  if (node.type === 'FallingCircles' && node.damageZone) return node.count;
  if (node.type === 'OrbitDash' && node.zone) return node.count;
  if (node.type === 'GroundCharge' && 'durationMs' in node.trail) {
    return (node.count ?? 1) * Math.max(2, Math.round(node.length / (node.width * 1.6)));
  }
  return node.type === 'Zone' || node.type === 'Vortex' || (node.type === 'Circle' && node.zone) ? 1 : 0;
}

/** 以最壞情況估算同時保存的軌跡數量。 */
function traceCount(node: BossAtom): number {
  if (node.type === 'InwardRings') return node.count;
  if (node.type === 'SpinningLine' || node.type === 'PullLine' || node.type === 'ThrownSnare' ||
      node.type === 'OrbitingArms' || node.type === 'ClosingSquare') return 1;
  if (node.type === 'PathPattern') return strokePaths(node.pattern).length;
  if (node.type === 'WaveStrokes') return node.maxLanes;
  if (node.type === 'RadialSummon' || node.type === 'CapturePoints' || node.type === 'AimedStrokes') return node.count;
  if (node.type === 'MovingCorridor') return 2;
  return node.type === 'ShrinkingRing' || (node.type === 'Circle' && node.vision) ? 1 : 0;
}

/** 先限制樹的深度和識別碼，再依實際波次與重複次數驗證單次施放。 */
function validateBossProgram(root: BossProgramNode): void {
  validateActionTree(root);
  if (expandedCount(root, zoneCount) > 128) throw new Error('首領持續區域超過快照上限。');
  if (expandedCount(root, traceCount) > 128) throw new Error('首領軌跡數超過快照上限。');
  if (bossActionWork(root) > MAX_BOSS_TASKS) throw new Error('首領動作展開後超過佇列上限。');
}

/** 驗證資料檔的形狀及首領、技能與樹節點的參照。 */
const bossTreesSchema = z.strictObject({
  $schema: z.string(), $source: z.string(),
  schemaVersion: z.literal(1),
  trees: z.array(z.strictObject({
    monsterId: id, fieldStageId: id.optional(), revision: z.literal(1),
    attacks: z.array(program).max(16), phases: z.array(phase).max(16).optional(), towerPhases: z.array(phase).max(16).optional(), root: node,
  })).max(128),
}).superRefine(({ trees }, context) => {
  const monsters = new Set<string>();
  for (const [index, tree] of trees.entries()) {
    const attacks = new Set(tree.attacks.map((entry) => entry.id));
    const nodes = new Set<string>();

    /** 限制巢狀深度與候選型別及招式 ID。 */
    function validate(current: BossTreeNode, depth: number): boolean {
      if (depth > 16 || nodes.size >= 128 || nodes.has(current.id)) return false;
      nodes.add(current.id);
      if (current.type === 'Action' && current.kind === 'Cast') {
        return attacks.has(current.attack);
      }
      if (current.type === 'Action' && current.kind === 'Atom') validateBossProgram(current.atom);
      if ('child' in current) return validate(current.child, depth + 1);
      if (!('children' in current)) return true;
      if (current.type === 'Selector' && current.policy === 'uniformReady') {
        if (current.children.some((child) => child.type !== 'Action' || child.kind !== 'Cast')) return false;
      }
      return current.children.every((child) => validate(child, depth + 1));
    }

    try {
      if (monsters.has(tree.monsterId) || attacks.size !== tree.attacks.length || !validate(tree.root, 1)) {
        context.addIssue({ code: 'custom', path: ['trees', index], message: invalidTreeMessage });
      }
      for (const attack of tree.attacks) {
        if ((attack.minPhase ?? 0) > (tree.phases?.length ?? 0)) throw new Error(invalidTreeMessage);
        if (attack.root.type !== 'Timeline') validateBossProgram(attack.root);
        if (attack.huntCharge) validateBossProgram(attack.huntCharge);
      }
      for (const phases of [tree.phases ?? [], tree.towerPhases ?? []]) {
        for (const [slot, entry] of phases.entries()) {
          if (slot > 0 && entry.atHpRatio >= phases[slot - 1]!.atHpRatio) throw new Error(invalidTreeMessage);
          if (entry.effect.kind === 'program') validateBossProgram(entry.effect.root);
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : invalidTreeMessage;
      context.addIssue({ code: 'custom', path: ['trees', index, 'attacks'], message });
    }

    monsters.add(tree.monsterId);
  }
});

/** 一隻首領的資料與行為樹。 */
export type BossTreeDefinition = z.infer<typeof bossTreesSchema>['trees'][number];
/** 可交給共用動作執行器的首領技能程式根節點。 */
export type BossProgramNode = ActionNode<BossAtom>;

export default bossTreesSchema;
