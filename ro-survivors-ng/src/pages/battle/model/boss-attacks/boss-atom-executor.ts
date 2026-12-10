import type { BossAtom, BossProgramNode } from '@entities/monster';
import { runActionNode } from '@shared/lib/combat-action';
import { z } from 'zod';

import type { BattleBossArea } from '../battle-state';
import type { AreaImpact, Point } from './cast';

const number = z.number();
const handle = z.number().int().positive();
const time = number.nonnegative();
const point = { x: number, y: number };
const area = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('circle'), ...point, radius: number.positive() }),
  z.strictObject({ kind: z.literal('cone'), ...point, angle: number, halfAngle: number.positive(), radius: number.positive() }),
]);
const fx = z.enum(['tail', 'thunder', 'surf', 'surfSecondary']);

const task = { at: time, handle };
const warning = { area, multiplier: number.nonnegative(), fx, pose: z.boolean() };
const queued = z.discriminatedUnion('type', [
  z.strictObject({ ...task, type: z.literal('aim'), fallback: z.strictObject(point), dx: number, dy: number,
    radius: number.positive(), windupMs: time, multiplier: number.nonnegative() }),
  z.strictObject({ ...task, type: z.literal('warn'), ...warning, windupMs: time }),
  z.strictObject({ ...task, type: z.literal('impact'), ...warning, warningId: handle, windupMs: time }),
  z.strictObject({ ...task, type: z.literal('finish') }),
]);

/** 等待推進的資料型工作。物件只在已接受的原子派工時建立。 */
export type BossAtomTask = z.infer<typeof queued>;
/** 接受時使用的場地與施放上下文。 */
export interface BossAtomHost {
  readonly now: number;
  readonly source: Point;
  readonly target: Point;
  readonly rng: () => number;
  readonly handle: number;
  pose(at: number): void;
  face(target: Point): void;
  summon(rng: () => number): void;
  enqueue(task: BossAtomTask): void;
}

export const BOSS_ATOM_IMPACTS = {
  tail: { areaFx: 'wave_cone', sound: 'water_spray', volume: 0.4, limit: 3 },
  thunder: { fx: 'str_lightning', sound: 'ef_thunderstorm', volume: 0.3, limit: 4 },
  surf: { areaFx: 'wave_cone', sound: 'waves', volume: 0.45, limit: 2, shake: { durationMs: 200, magnitude: 3 } },
  surfSecondary: { areaFx: 'wave_cone' },
} as const satisfies Record<z.infer<typeof fx>, AreaImpact>;

/** 可保存的警示與工作同時記錄，以便還原時沿用預警 ID 及到期順序。 */
export const bossAtomQueueSchema = z.array(queued).max(4096);

/** 直接執行原子。排程在接收時定序，落雷則等到投放時才讀取目標座標。 */
export function startBossAtom(atom: BossAtom, context: BossAtomHost): boolean {
  const { handle, now, source, target } = context;
  switch (atom.type) {
    case 'Pose':
      context.pose(now);
      return true;
    case 'Summon':
      context.summon(context.rng);
      return true;
    case 'FallingCircles':
      context.pose(now);
      for (let wave = 0; wave < atom.count; wave++) {
        const angle = context.rng() * Math.PI * 2;
        const offset = wave === 0 ? 0 : context.rng() * atom.spread;
        context.enqueue({ type: 'aim', handle, at: now + wave * atom.intervalMs, fallback: target,
          dx: Math.cos(angle) * offset, dy: Math.sin(angle) * offset, radius: atom.radius,
          windupMs: atom.windupMs, multiplier: atom.multiplier });
      }
      return true;
    case 'Cone': {
      const angle = Math.atan2(target.y - source.y, target.x - source.x);
      context.face(target);
      context.enqueue({ type: 'warn', at: now, handle, windupMs: atom.windupMs, multiplier: atom.multiplier,
        area: { kind: 'cone', x: source.x, y: source.y, angle, halfAngle: atom.halfAngle, radius: atom.radius },
        fx: 'tail', pose: true });
      return true;
    }
    case 'ConeWaves': {
      const aim = Math.atan2(target.y - source.y, target.x - source.x);
      const spacing = 2 * Math.PI / atom.count;
      context.face(target);
      for (let wave = 0; wave < atom.waves; wave++) {
        const direction = aim + (wave % 2) * spacing / 2;
        for (let index = 0; index < atom.count; index++) {
          const area = { kind: 'cone', x: source.x, y: source.y, angle: direction + index * spacing,
            halfAngle: spacing / 4, radius: atom.radius } satisfies BattleBossArea;
          context.enqueue({ type: 'warn', at: now + wave * atom.windupMs, handle, area, windupMs: atom.windupMs,
            multiplier: atom.multiplier, fx: index === 0 ? 'surf' : 'surfSecondary', pose: index === 0 });
        }
      }
      return true;
    }
  }
}

/** 透過技能原子的共用執行器登記一個首領技能程式。 */
export function startBossProgram(root: BossProgramNode, context: BossAtomHost): boolean {
  return runActionNode(root, context, 1, startBossAtom);
}

/** 在到期時間後插入工作。同時刻依原登記次序結算。 */
export function enqueueBossAtom(queue: BossAtomTask[], next: BossAtomTask): void {
  let i = queue.length;
  while (i > 0 && queue[i - 1]!.at > next.at) i--;
  if (i === queue.length) queue.push(next);
  else queue.splice(i, 0, next);
}
