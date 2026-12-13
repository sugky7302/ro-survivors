import type { BossAtomTask } from './boss-atom-queue';
import { z } from 'zod';

const number = z.number();
const ms = number.nonnegative();
const id = number.int().positive();
const point = z.strictObject({ x: number, y: number });
const points = z.array(point).min(2).max(96);
const stroke = z.strictObject({
  points, width: number.positive(), paintMs: ms.positive(), lingerMs: ms,
  damage: ms, residueDamage: ms, quiet: z.boolean(), inkId: id,
});

/** 只接受版本 1 的蛇王工作，避免把無效的舊欄位帶入共用排程。 */
const inkJobSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('aim'), fallback: point, last: z.boolean() }),
  z.strictObject({ kind: z.literal('startStroke'), stroke, previewId: id }),
  z.strictObject({ kind: z.literal('paint'), stroke, elapsed: ms, hit: z.boolean() }),
  z.strictObject({ kind: z.literal('residue'), stroke }),
  z.strictObject({ kind: z.literal('clear'), ids: z.array(id).min(1).max(2) }),
  z.strictObject({ kind: z.literal('spawn'), defId: z.enum(['ink_snake', 'ink_serpent']), point }),
  z.strictObject({ kind: z.literal('seal'), point, elapsed: ms, progress: ms, traceId: id }),
  z.strictObject({ kind: z.literal('wash'), point, elapsed: ms, traceId: id }),
  z.strictObject({ kind: z.literal('frame'), point, elapsed: ms, traceId: id }),
  z.strictObject({ kind: z.literal('startClean'), points, previewId: id, cleanId: id, shadeId: id }),
  z.strictObject({ kind: z.literal('clean'), points, elapsed: ms, cleanId: id, shadeId: id }),
]);

const oldTask = z.strictObject({
  type: z.literal('ink'), at: ms, handle: id, skillKey: z.string().min(1).optional(), job: inkJobSchema,
});

// 只在讀檔時補回舊版未保存的參數。新施放一律使用動作樹中的設定。
const sound = { sound: 'ef_poisonattack', volume: 0.35, limit: 3 };
const vision = { durationMs: 10000, distance: 280, radius: 80, intervalMs: 500, damage: 0.12,
  announcement: 'battle.announcement.washTheInkOffInTheWater', sound: { sound: 'water_spray', volume: 0.4, limit: 2 } };
const seal = { radius: 70, durationMs: 8000, captureMs: 1500, decay: 0.5, shrink: 0.65,
  burstRadius: 126, multiplier: 1.8, heal: 0.025, sound: { sound: 'magnus', volume: 0.3, limit: 2 } };
const ring = { outer: 1600, start: 760, end: 380, durationMs: 15000, graceMs: 1000, intervalMs: 500, damage: 0.35 };
const corridor = { width: 150, length: 420, durationMs: 7000, intervalMs: 500, damage: 0.5 };
const curve = { reach: 430, bend: 230, steps: 16, sketchMs: 900,
  brush: { width: 85, paintMs: 450, lingerMs: 6000, damage: 2, residueDamage: 0.25, sound } };

/** 將靜音旗標還原為可選音效。已鎖定的點與筆尖命中進度保持原值。 */
function restoreStroke({ quiet, ...saved }: z.infer<typeof stroke>) {
  return { ...saved, sound: quiet ? undefined : sound };
}

/** 轉換舊工作但不重新抽取路徑。若缺少必要欄位，保留原資料供共用驗證拒絕。 */
export function upgradeInkTask(entry: unknown): unknown {
  if (!entry || typeof entry !== 'object' || !('type' in entry)) return entry;
  if ((entry.type === 'impact' || entry.type === 'warn') && 'fx' in entry && entry.fx === 'inkEyes' &&
      !('vision' in entry)) return { ...entry, vision };
  if (entry.type !== 'ink') return entry;
  const parsed = oldTask.safeParse(entry);
  if (!parsed.success) return entry;
  const { job, at, handle, skillKey } = parsed.data;
  const task = { at, handle, skillKey };
  switch (job.kind) {
    case 'aim': return { ...task, type: 'aimStroke', fallback: job.fallback, curve };
    case 'startStroke':
      return { ...task, type: 'startStroke', stroke: restoreStroke(job.stroke), previewId: job.previewId };
    case 'paint':
      return { ...task, type: 'paintStroke', stroke: restoreStroke(job.stroke), elapsed: job.elapsed, hit: job.hit };
    case 'residue': return { ...task, type: 'strokeResidue', stroke: restoreStroke(job.stroke) };
    case 'clear': return { ...task, type: 'clearTraces', ids: job.ids };
    case 'spawn': return { ...task, type: 'spawnAt', defId: job.defId, point: job.point };
    case 'seal':
      return { ...task, type: 'capturePoint', seal, point: job.point, traceId: job.traceId,
        elapsed: job.elapsed, progress: job.progress };
    case 'wash':
      return { ...task, type: 'washVision', vision, point: job.point, traceId: job.traceId, elapsed: job.elapsed };
    case 'frame':
      return { ...task, type: 'shrinkRing', ring, point: job.point, traceId: job.traceId, elapsed: job.elapsed };
    case 'startClean':
      return { ...task, type: 'startCorridor', corridor, points: job.points, previewId: job.previewId,
        cleanId: job.cleanId, shadeId: job.shadeId };
    case 'clean':
      return { ...task, type: 'moveCorridor', corridor, points: job.points, elapsed: job.elapsed,
        cleanId: job.cleanId, shadeId: job.shadeId };
  }
}

/** 比對舊代碼能表示的音效。若音量或同時播放數不同，必須保留完整設定。 */
function sameSound(actual: typeof sound, expected: typeof sound): boolean {
  return actual.sound === expected.sound && actual.volume === expected.volume && actual.limit === expected.limit;
}

/** 只有能完整還原的工作才使用版本 1 短代碼。自訂筆畫音效和印記參數直接保存。 */
export function encodeInkTask(task: BossAtomTask): z.infer<typeof oldTask> | undefined {
  const { at, handle, skillKey } = task;
  const base = { type: 'ink', at, handle, skillKey } as const;
  if (task.type === 'clearTraces') return { ...base, job: { kind: 'clear', ids: task.ids } };
  if (task.type === 'spawnAt' && (task.defId === 'ink_snake' || task.defId === 'ink_serpent')) {
    return { ...base, job: { kind: 'spawn', defId: task.defId, point: task.point } };
  }
  if (task.type === 'capturePoint') {
    const s = task.seal;
    if (s.radius !== seal.radius || s.durationMs !== seal.durationMs || s.captureMs !== seal.captureMs ||
        s.decay !== seal.decay || s.shrink !== seal.shrink || s.burstRadius !== seal.burstRadius ||
        s.multiplier !== seal.multiplier || s.heal !== seal.heal || !sameSound(s.sound, seal.sound)) return;
    return { ...base, job: { kind: 'seal', point: task.point, traceId: task.traceId,
      elapsed: task.elapsed, progress: task.progress } };
  }
  if (task.type !== 'startStroke' && task.type !== 'paintStroke' && task.type !== 'strokeResidue') return;
  const { sound: effect, ...data } = task.stroke;
  if (effect && !sameSound(effect, sound)) return;
  const stroke = { ...data, quiet: !effect };
  if (task.type === 'startStroke') return { ...base, job: { kind: 'startStroke', stroke, previewId: task.previewId } };
  if (task.type === 'paintStroke') return { ...base, job: { kind: 'paint', stroke, elapsed: task.elapsed, hit: task.hit } };
  return { ...base, job: { kind: 'residue', stroke } };
}
