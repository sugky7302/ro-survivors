import { z } from 'zod';
import { MAX_BOSS_TASKS } from '../monsters/boss-action-budget';
import { fieldAngle } from './geometry';

const point = z.strictObject({ x: z.number(), y: z.number() });
const number = z.number();
const fireFx = z.enum(['str_firehit1', 'str_firehit2', 'str_firehit3']);

/** 讀取版本 1 的寒冰與蒸汽命中代碼。 */
const workshopCueSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('slow'), factor: number.positive(), durationMs: number.positive() }),
  z.strictObject({ kind: z.literal('freeze'), chance: number.min(0).max(1) }),
  z.strictObject({ kind: z.literal('frostVortex') }),
  z.strictObject({ kind: z.literal('windPush'), angle: number }),
  z.strictObject({ kind: z.literal('galeDash'), to: point }),
  z.strictObject({ kind: z.literal('driftFire'), point, fx: fireFx, first: z.boolean() }),
  z.strictObject({ kind: z.literal('boardWave'), point, audible: z.boolean() }),
]);

/** 只接受版本 1 能保存的工作。轉換時不得重新抽取亂數。 */
const workshopJobSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.enum(['coldBolt', 'stormGust']), fallback: point, dx: number, dy: number }),
  z.strictObject({ kind: z.literal('frostNova'), origin: point, innerRadius: number.nonnegative(), radius: number.positive() }),
  z.strictObject({ kind: z.literal('windPush'), angle: number, elapsed: number.positive() }),
  z.strictObject({ kind: z.literal('galeBurst'), first: z.boolean() }),
  z.strictObject({ kind: z.literal('driftDash'), to: point }),
  z.strictObject({ kind: z.literal('driftWarning'), from: point, to: point, windupMs: number.positive(),
    fx: fireFx, first: z.boolean() }),
  z.strictObject({ kind: z.literal('steamBoard'), center: point, wave: number.int().min(0).max(3) }),
]);

const legacyTask = z.strictObject({
  type: z.literal('workshop'), at: number.nonnegative(), handle: number.int().positive(),
  skillKey: z.string().min(1).optional(), job: workshopJobSchema,
});
const legacyWarning = z.looseObject({
  type: z.enum(['warn', 'impact']), area: z.looseObject({ x: number, y: number, radius: number.positive() }),
  workshopCue: workshopCueSchema.optional(), fx: z.string(),
});

// 舊存檔沒有保存以下參數。固定使用版本 1 規格，避免日後調整資料時改變施放中的招式。
const push = { kind: 'push', distance: 140, durationMs: 200, stepMs: 20 };
const freeze = { kind: 'freeze', chance: 1 / 3 };
const slow = { kind: 'slow', factor: 0.35, durationMs: 1800 };
const burst = { radius: 55, fx: 'str_freeze', sound: { sound: 'ef_icearrow', volume: 0.4, limit: 3 } };

/** 恢復漂移的指定落點、火焰素材與延遲傷害。 */
function driftEffects(endpoint: z.infer<typeof point>, fx: string, first: boolean) {
  return {
    endpoint, endpointEffect: { radius: 48, fx, sound: first ? { sound: 'ef_firehit', volume: 0.35, limit: 4 } : undefined },
    zone: { radius: 60, style: 'fire', durationMs: 3500, damage: { intervalMs: 500, multiplier: 0.3, delayMs: 150 } },
  };
}

/** 舊棋盤只有左上角的格子會播放水花聲。 */
function boardEffects(center: z.infer<typeof point>, audible: boolean) {
  return {
    center, centerEffect: { fx: 'waterRing', radius: 58.5 },
    impactSound: audible ? { sound: 'water_spray', volume: 0.4, limit: 2 } : undefined,
  };
}

/** 展開已經起手的預警或命中，保留原本的識別碼與到期時間。 */
function restoreWarning(saved: z.infer<typeof legacyWarning>): unknown {
  const { workshopCue: cue, ...task } = saved;
  if (!cue) {
    const { x, y, radius } = task.area;
    return { ...task, pointEffect: { fx: 'blackBubble', points: [{ x, y }], radius } };
  }
  if (cue.kind === 'slow' || cue.kind === 'freeze') return { ...task, onHit: cue };
  if (cue.kind === 'windPush') return { ...task, onHit: push };
  if (cue.kind === 'frostVortex') {
    return { ...task, onHit: { kind: 'slow', factor: 0.5, durationMs: 2400 },
      zone: { radius: 220, durationMs: 3200, style: 'vortex', slow: 0.35,
        damage: { intervalMs: 600, multiplier: 0.45, delayMs: 300 } } };
  }
  if (cue.kind === 'galeDash') {
    return { ...task, onHit: { kind: 'slow', factor: 0.4, durationMs: 2000 },
      dash: { to: cue.to, durationMs: 280, trail: { ...burst, count: 3 } } };
  }
  if (cue.kind === 'driftFire') return { ...task, ...driftEffects(cue.point, cue.fx, cue.first) };
  return { ...task, ...boardEffects(cue.point, cue.audible) };
}

/** 把單筆舊工作轉為同時刻的共用工作。棋盤依原先的列序展開。 */
function restoreJob(saved: z.infer<typeof legacyTask>): unknown[] {
  const { job, at, handle, skillKey } = saved;
  const task = { at, handle, skillKey };
  if (job.kind === 'coldBolt' || job.kind === 'stormGust') {
    const cold = job.kind === 'coldBolt';
    return [{ ...task, type: 'aim', fallback: job.fallback, dx: job.dx, dy: job.dy,
      radius: cold ? 68 : 82, windupMs: cold ? 950 : 1100, multiplier: cold ? 1.6 : 1.7,
      fx: cold ? 'coldBolt' : 'frostGust', onHit: cold ? slow : freeze }];
  }
  if (job.kind === 'frostNova') {
    return [{ ...task, type: 'warn', area: { kind: 'ring', ...job.origin, innerRadius: job.innerRadius, radius: job.radius },
      windupMs: 1050, multiplier: 2.3, fx: 'frostNova', pose: true, onHit: { kind: 'freeze', chance: 0.5 } }];
  }
  if (job.kind === 'windPush') return [{ ...task, type: 'knockback', angle: job.angle, elapsed: job.elapsed, push }];
  if (job.kind === 'galeBurst') {
    return [{ ...task, type: 'trailBurst', effect: { ...burst, sound: job.first ? burst.sound : undefined } }];
  }
  if (job.kind === 'driftDash') return [{ ...task, type: 'dashStep', durationMs: 110, to: job.to }];
  if (job.kind === 'driftWarning') {
    const { from, to } = job;
    return [{ ...task, type: 'warn', area: { kind: 'line', ...from, angle: fieldAngle(from, to),
      radius: Math.hypot(to.x - from.x, to.y - from.y), width: 80 }, pose: false, fx: 'quiet',
      windupMs: job.windupMs, multiplier: 2, ...driftEffects(to, job.fx, job.first) }];
  }
  const tiles = [];
  if (job.kind === 'steamBoard') {
    for (let row = 0; row < 3; row++) for (let column = 0; column < 3; column++) {
      if ((row + column + job.wave) % 2) continue;
      const center = { x: job.center.x + (column - 1) * 130, y: job.center.y + (row - 1) * 130 };
      tiles.push({ ...task, type: 'warn', fx: 'quiet', pose: false, windupMs: 1000, multiplier: 2.1,
        area: { kind: 'line', x: center.x - 61, y: center.y, angle: 0, radius: 122, width: 122 },
        ...boardEffects(center, row + column === 0) });
    }
  }
  return tiles;
}

/** 僅轉換舊工作。格式不符時交由嚴格佇列驗證拒絕，不丟棄任何排程。 */
export function upgradeWorkshopQueue(raw: unknown): unknown {
  if (!Array.isArray(raw) || raw.length > MAX_BOSS_TASKS) return raw;
  const queue: unknown[] = [];
  for (const entry of raw) {
    if (entry?.type === 'workshop') {
      const old = legacyTask.safeParse(entry);
      if (!old.success) return raw;
      queue.push(...restoreJob(old.data));
    } else if (entry?.workshopCue !== undefined ||
        (entry?.fx === 'pyramidRings' && entry.pointEffect === undefined && !entry.pyramidCue)) {
      const old = legacyWarning.safeParse(entry);
      if (!old.success) return raw;
      queue.push(restoreWarning(old.data));
    } else {
      queue.push(entry);
    }
    if (queue.length > MAX_BOSS_TASKS) return raw;
  }
  return queue;
}
