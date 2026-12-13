import { z } from 'zod';
import type { BossAtomTask } from './boss-atom-queue';

const number = z.number();
const index = number.int().nonnegative();
const point = z.strictObject({ x: number, y: number });

/** 讀取版本 1 的吉芬與薩滿工作。 */
const fieldJobSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('bite'), angle: number, first: z.boolean() }),
  z.strictObject({ kind: z.literal('diveTick'), fallback: point, warningId: index.positive(), elapsed: index.positive() }),
  z.strictObject({ kind: z.literal('push'), angle: number, elapsed: index.positive() }),
  z.strictObject({ kind: z.literal('poisonTick') }),
  z.strictObject({ kind: z.literal('sacWatch'), eggId: index.positive(), warningId: index.positive(), endsAt: number, canceled: z.literal(true).optional() }),
  z.strictObject({ kind: z.literal('shamanDraw'), index: index.max(8), point }),
]);

/** 讀取版本 1 的場地效果代碼。 */
const fieldCueSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('bite'), first: z.boolean() }),
  z.strictObject({ kind: z.literal('spit') }),
  z.strictObject({ kind: z.literal('web') }),
  z.strictObject({ kind: z.literal('sac'), eggId: index.positive() }),
  z.strictObject({ kind: z.literal('dive'), fallback: point }),
  z.strictObject({ kind: z.literal('gust'), fallback: point }),
  z.strictObject({ kind: z.literal('grid'), lane: point }),
]);

const oldJob = z.strictObject({
  type: z.literal('field'), at: number.nonnegative(), handle: index.positive(),
  skillKey: z.string().min(1).optional(), job: fieldJobSchema,
});
const oldWarning = z.looseObject({ type: z.enum(['warn', 'impact']), fieldCue: fieldCueSchema });

// 舊快照只保存代碼。用當時的規格補足施放中的工作，避免日後調整招式影響續玩。
const poison = { kind: 'poison', durationMs: 3000, intervalMs: 500, multiplier: 0.15, radius: 22 };
const sound = { sound: 'ef_poisonattack', volume: 0.35, limit: 3 };
const push = { kind: 'push', distance: 300, durationMs: 320, stepMs: 20, radial: true };
const flight = { stepMs: 20, trackMs: 1900, responseMs: 240, climbMs: 350, descentMs: 260,
  landBeforeMs: 240, height: 280, fade: 0.9 };

/** 已顯示與尚未顯示的毒咬使用相同的附加效果。 */
function bite(first: boolean) {
  return { splash: { radius: 104, distance: 156 }, onHit: poison, impactSound: first ? sound : undefined };
}

/** 工作仍在原有的位置和時刻執行。俯衝的備用座標由同一預警保存。 */
function restoreJob({ job, ...task }: z.infer<typeof oldJob>): unknown {
  switch (job.kind) {
    case 'bite':
      return { ...task, type: 'fixedCone', angle: job.angle, halfAngle: 0.55, radius: 260,
        windupMs: 750, multiplier: 2.2, ...bite(job.first) };
    case 'diveTick':
      return { ...task, type: 'trackLanding', warningId: job.warningId, elapsed: job.elapsed };
    case 'push':
      return { ...task, type: 'knockback', angle: job.angle, elapsed: job.elapsed, push };
    case 'poisonTick':
      return { ...task, type: 'poisonTick', poison };
    case 'sacWatch':
      return { ...task, type: 'watchUnit', unitId: job.eggId, warningId: job.warningId,
        stepMs: 20, endsAt: job.endsAt, canceled: job.canceled };
    case 'shamanDraw':
      return { ...task, type: 'fallingShot', point: job.point, last: job.index === 8, radius: 115,
        windupMs: 1400, multiplier: 0, trueDamage: 0.25, fx: job.index === 0 ? 'shamanLead' : 'shamanArea',
        projectile: { delayMs: 880, offsetX: 90, spreadX: 60, offsetY: 30, spreadY: 40,
          height: 280, heightSpread: 80, radius: 80 } };
  }
}

/** 還原預警的效果。舊蛛卵把傷害倍率放在孵化程式內，原預警倍率為零。 */
function restoreWarning({ fieldCue: cue, ...task }: z.infer<typeof oldWarning>): unknown {
  switch (cue.kind) {
    case 'bite': return { ...task, ...bite(cue.first) };
    case 'spit':
      return { ...task, overlay: 'venom', zone: { style: 'poison', radius: 75, durationMs: 5000,
        damage: { intervalMs: 500, delayMs: 0, multiplier: 0.25 } } };
    case 'web': return { ...task, zone: { style: 'web', radius: 80, durationMs: 4000, slow: 0.35 } };
    case 'sac':
      return { ...task, multiplier: 1.8, hatch: { egg: cue.eggId, minionId: 'argiope_spawn',
        count: 2, distance: 50, stepMs: 20, sound } };
    case 'dive':
      return { ...task, dive: { flight, fallback: cue.fallback }, impactShake: { durationMs: 300, magnitude: 5 } };
    case 'gust': return { ...task, onHit: push, pushFallback: cue.fallback };
    case 'grid':
      return { ...task, center: cue.lane, leadImpact: { sound: { sound: 'ef_bash', volume: 0.4, limit: 3 },
        shake: { durationMs: 150, magnitude: 3 } } };
  }
}

/** 僅展開可識別的舊工作。後續嚴格驗證會拒絕不完整的資料。 */
export function upgradeFieldTask(entry: unknown): unknown {
  if (!entry || typeof entry !== 'object') return entry;
  if ('type' in entry && entry.type === 'field') {
    const old = oldJob.safeParse(entry);
    if (old.success) return restoreJob(old.data);
  } else if ('fieldCue' in entry) {
    const old = oldWarning.safeParse(entry);
    if (old.success) return restoreWarning(old.data);
  }
  return entry;
}

/** 只壓縮能無損還原的版本 1 工作。自訂的數值直接保存在共用欄位。 */
export function encodeFieldTask(task: BossAtomTask) {
  if (task.type === 'watchUnit' && task.stepMs === 20) {
    const { at, handle, skillKey, unitId, warningId, endsAt, canceled } = task;
    return { type: 'field', at, handle, skillKey,
      job: { kind: 'sacWatch', eggId: unitId, warningId, endsAt, canceled } } as const;
  }
  if (task.type !== 'warn' && task.type !== 'impact') return task;
  const { hatch, zone } = task;
  if (hatch && task.multiplier === 1.8 && hatch.minionId === 'argiope_spawn' &&
      hatch.count === 2 && hatch.distance === 50 && hatch.stepMs === 20 && hatch.sound.sound === sound.sound &&
      hatch.sound.volume === sound.volume && hatch.sound.limit === sound.limit) {
    const { hatch: _hatch, ...rest } = task;
    return { ...rest, multiplier: 0, fieldCue: { kind: 'sac', eggId: hatch.egg } } as const;
  }
  if (zone?.style === 'web' && zone.radius === 80 && zone.durationMs === 4000 && zone.slow === 0.35) {
    const { zone: _zone, ...rest } = task;
    return { ...rest, fieldCue: { kind: 'web' } } as const;
  }
  return task;
}
