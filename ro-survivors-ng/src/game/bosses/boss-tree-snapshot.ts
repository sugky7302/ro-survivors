import { z } from 'zod';

import { MAX_BOSS_TASKS } from '../monsters/boss-action-budget';
import { festivalPeersSchema } from '../modes/festival/festival-encounter-queue';
import { encodeFieldTask, upgradeFieldTask } from './legacy-field';
import { encodeInkTask, upgradeInkTask } from './legacy-ink';
import { upgradeWorkshopQueue } from './legacy-workshop';
import { capturePyramidCue, restorePyramidCue } from './legacy-pyramid-task';
import { bossAtomAreaSchema, bossAtomQueueSchema, type BossAtomTask } from './boss-atom-queue';

const count = z.number().int().nonnegative();
const time = z.number();
/** 使用固定上限驗證節點陣列。 */
const list = (item: z.ZodNumber) => z.array(item).min(1).max(128);
const point = z.strictObject({ x: time, y: time });
const blade = z.strictObject({ x: time, y: time, radius: time.positive(), angle: time, elevation: time.optional() });
const [circle, cone, line, ring] = bossAtomAreaSchema.options;
const traceArea = z.discriminatedUnion('kind', [
  circle, cone, line, ring.extend({ gapAngle: time.optional(), gapWidth: time.positive().optional() }),
]);
const tree = z.strictObject({
  states: list(count.max(3)), cursors: list(count.max(128)), timers: list(time),
  handles: list(count), once: list(time),
});

/** 同一局的首領亂數、工作識別碼及群組冷卻。 */
export const bossDirectorSnapshotSchema = z.strictObject({
  version: z.literal(1), elapsedMs: time.nonnegative(), rng: count.max(0xffffffff), nextWarning: count.positive(),
  nextHandle: count.positive(), groupReadyAt: z.array(z.tuple([z.string(), time.nonnegative()])).max(128),
});

/** 一隻首領的工作及樹狀態。已失效的動作不寫入快照。 */
export const bossTreeSnapshotSchema = z.strictObject({
  version: z.literal(1), tree, born: time.nonnegative(),
  readyAt: z.array(time.nonnegative()).max(16), globalReadyAt: time.nonnegative(),
  lockedUntil: time.nonnegative(), phaseAt: time.nonnegative(),
  animStart: time.nullable(), queue: z.preprocess(upgradeLegacyQueue, bossAtomQueueSchema),
  motionHandle: count.optional(), flightHandle: count.optional(),
  motion: z.strictObject({
    from: point, to: point, start: time, end: time, kind: z.enum(['dash', 'jump']), jumpHeight: time.optional(),
  }).optional(),
  elevation: time.nonnegative().optional(),
  burrowHandle: count.optional(),
  burrow: z.strictObject({ until: time, start: time, sinkMs: time.positive() }).optional(),
  flight: z.strictObject({ until: time, elevation: time, opacity: time }).optional(),
  fade: z.strictObject({ start: time, durationMs: time, from: time, to: time }).optional(),
  bellLastTick: time.optional(),
  inkVisionUntil: time.optional(),
  geffenTier3: z.literal(true).optional(),
  formation: z.strictObject({ sourceId: count.positive(), until: time }).optional(),
  reactiveGuard: z.strictObject({ until: time, healTo: time, readyAt: time, handle: count.positive(),
    skillKey: z.string().min(1).optional() }).optional(),
  trueDamageReadyAt: time.optional(),
  bladeHandle: count.positive().optional(),
  blades: z.array(blade).max(8).optional(),
  spears: z.array(z.tuple([count.positive(), z.array(z.tuple([count.max(2), blade])).max(3)])).max(16).optional(),
  throneBusyUntil: time.optional(),
  guard: z.strictObject({ until: time, reduction: time.min(0).max(1) }).optional(),
  guardHitAt: time.optional(),
  venom: z.strictObject({ until: time, handle: count.positive() }).optional(),
  festivalPeers: festivalPeersSchema.optional(),
  traces: z.array(z.strictObject({
    id: count.positive(),
    style: z.enum(['thunder', 'spear', 'guards', 'net', 'ink_sketch', 'ink_stroke', 'ink_seal', 'ink_frame', 'ink_clean', 'ink_water']),
    areas: z.array(traceArea).max(96),
  })).max(128).optional(),
  counteredHandles: z.array(count.positive()).max(MAX_BOSS_TASKS).optional(),
  randomByHandle: z.array(z.tuple([count.positive(), count.max(0xffffffff)])).max(16).optional(),
  zones: z.array(z.strictObject({
    kind: z.literal('circle'), x: time, y: time, radius: time.positive(), id: count.positive(),
    style: z.enum(['fire', 'ink', 'vortex', 'rose_vortex', 'mochi', 'poison', 'web']), pulledAt: time, totalMs: time, endsAt: time,
    slow: time.max(1).optional(),
    pull: z.strictObject({ speed: time.positive(), innerRadius: time.nonnegative() }).optional(),
  })).max(128).optional(),
});

/** 同局所有首領共用的版本化狀態。 */
export type BossDirectorSnapshot = z.infer<typeof bossDirectorSnapshotSchema>;
/** 個別首領的版本化工作和節點狀態。 */
export type BossTreeSnapshot = z.infer<typeof bossTreeSnapshotSchema>;

/** 只有寫入單局存檔時才將可相容的預警壓縮成版本 1 格式，保留執行中的共用工作。 */
export function encodeBossTreeSnapshot(snapshot: BossTreeSnapshot | undefined) {
  return snapshot && { ...snapshot, queue: snapshot.queue.map((task) => encodeInkTask(task) ?? encodeFieldTask(task)) };
}

/** 複製可變的哥布林工作，並將可相容的預警寫成版本 1 格式。 */
export function captureBossTask(task: BossAtomTask): BossAtomTask {
  if (task.type === 'goblin') return { ...task, job: { ...task.job } };
  if (task.type === 'warn' || task.type === 'impact') {
    // 舊墓穴環陣缺少欄位時固定播放黑泡泡。新資料可明確停用。
    if (task.fx === 'pyramidRings' && !task.pointEffect && !task.pyramidCue) return { ...task, pointEffect: null };
    return capturePyramidCue(task);
  }
  return task;
}

/** 只補回舊快照缺少的排程參數。已保存的參數、停用設定與接續點優先。 */
export function restoreLegacyBossTasks(monsterId: string, queue: BossAtomTask[]): void {
  for (const task of queue) {
    if ((task.type === 'warn' || task.type === 'impact') && task.pyramidCue) restorePyramidCue(task);
    // 舊版在預警開始時才建立冰霜新星的環形區域。重播事件依內徑、外徑的順序寫入。
    if (task.type === 'warn' && task.fx === 'frostNova' && task.area.kind === 'ring') {
      const { radius, ...ring } = task.area;
      task.area = { ...ring, radius };
    }
  }
  if (monsterId === 'bacsojin') restoreLakeEffects(queue);
  if (monsterId === 'kraken') restoreKrakenTasks(queue);
}

/** 舊湖面預警以特效名稱隱含紙鶴中點與蓮花每圈的第一個音效。 */
function restoreLakeEffects(queue: BossAtomTask[]): void {
  for (const task of queue) {
    if (task.type !== 'warn' && task.type !== 'impact') continue;
    if (task.fx === 'jadeLine' && task.center && task.centerEffect === undefined) {
      task.centerEffect = { fx: 'rose', radius: 85 };
    }
    if (task.fx === 'lotusLead' && task.impactSound === undefined) {
      task.impactSound = { sound: 'water_spray', volume: 0.35, limit: 3 };
    }
  }
}

/** 還原海怪招式的地形、週期傷害與外圈接續點。 */
function restoreKrakenTasks(queue: BossAtomTask[]): void {
  for (const task of queue) {
    if (task.type !== 'aim' && task.type !== 'warn' && task.type !== 'impact') continue;
    if (task.fx === 'inkCloud' || task.fx === 'inkCloudLead') {
      task.damageZone ??= { style: 'ink', durationMs: 6000, intervalMs: 500, multiplier: 0.3 };
    }
    if (task.type === 'aim') continue;
    if (task.fx === 'tentacle' || task.fx === 'tentacleLead') task.requireWalkable ??= true;
    if (task.fx === 'krakenCross' && task.area.kind === 'line') {
      task.lineEffect ??= { fx: 'tentacle', count: 5, radius: task.area.width * 0.6 };
    }
    // 只有外圈需要接續。內圈已是最後一擊。
    if (task.type !== 'impact' || task.continuation || task.fx !== 'krakenOuter' || task.area.kind !== 'ring') continue;
    task.continuation = {
      programId: 'inner-wave', timelineId: 'inner-wave.v1', nodeId: 'outer',
      target: { x: task.area.x, y: task.area.y },
    };
  }
}

/** 共用佇列驗證前才展開舊代碼。已使用共用工作時不再複製佇列。 */
function upgradeLegacyQueue(raw: unknown): unknown {
  if (!Array.isArray(raw) || raw.length > MAX_BOSS_TASKS) return raw;
  const queue = upgradeWorkshopQueue(raw);
  if (!Array.isArray(queue)) return queue;
  if (!queue.some((entry) => entry?.type === 'field' || entry?.fieldCue !== undefined ||
      entry?.type === 'ink' || entry?.fx === 'inkEyes')) return queue;
  return queue.map((entry) => upgradeInkTask(upgradeFieldTask(entry)));
}
