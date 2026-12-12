import { z } from 'zod';

import { festivalPeersSchema } from '../../stages/festival/festival-encounter-queue';
import { bossAtomAreaSchema, bossAtomQueueSchema } from './boss-atom-queue';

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
  animStart: time.nullable(), queue: bossAtomQueueSchema,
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
