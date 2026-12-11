import type { BattleEvent } from '../../model/battle-state';
import type { BossAtomTask } from '../../model/boss-runtime/boss-atom-queue';
import type { CircleArea, Impact, PersistentArea, Point } from '../../model/boss-runtime/cast';
import { circle, offset } from '../../model/boss-runtime/goblin-attacks';

/** 共用排程器解碼後交給寒冰招式的工作及命中資料。 */
type WorkshopTask = Extract<BossAtomTask, { type: 'workshop' }>;
/** 目前已到期且預警仍有效的命中。 */
type WorkshopImpact = Extract<BossAtomTask, { type: 'impact' }>;

/** 寒冰招式使用共用時鐘、工作佇列、碰撞與玩家狀態。 */
export interface ToyFactoryRuntime {
  readonly source: Point;
  target(): Point | undefined;
  push(from: Point, to: Point): void;
  warn(task: Extract<BossAtomTask, { type: 'warn' }>): void;
  enqueue(task: WorkshopTask): void;
  emit(event: Extract<BattleEvent, { type: 'boss_area_fx' }>): void;
  effect(point: Point, radius: number, impact: Impact): void;
  persist(area: CircleArea, durationMs: number, spec: PersistentArea): void;
  dash(from: Point, to: Point, durationMs: number): void;
  freeze(chance: number): void;
  slow(factor: number, durationMs: number): void;
}

/** 推進追蹤落點、環形預警及擊退。新工作保留施放來源。 */
export function advanceToyFactoryJob(task: WorkshopTask, runtime: ToyFactoryRuntime): void {
  const { at, handle, job, skillKey } = task;
  switch (job.kind) {
    case 'coldBolt':
    case 'stormGust': {
      const aim = runtime.target() ?? job.fallback;
      const point = { x: aim.x + job.dx, y: aim.y + job.dy };
      const coldBolt = job.kind === 'coldBolt';
      runtime.warn({ type: 'warn', at, handle, skillKey, pose: false,
        area: circle(point, coldBolt ? 68 : 82), windupMs: coldBolt ? 950 : 1100, multiplier: coldBolt ? 1.6 : 1.7,
        fx: coldBolt ? 'coldBolt' : 'frostGust',
        workshopCue: coldBolt ? { kind: 'slow', factor: 0.35, durationMs: 1800 } : { kind: 'freeze', chance: 1 / 3 } });
      break;
    }
    case 'frostNova':
      runtime.warn({ type: 'warn', at, handle, skillKey,
        area: { kind: 'ring', ...job.origin, innerRadius: job.innerRadius, radius: job.radius },
        windupMs: 1050, multiplier: 2.3, fx: 'frostNova', pose: true, workshopCue: { kind: 'freeze', chance: 0.5 } });
      break;
    case 'windPush': {
      const player = runtime.target();
      const total = 140 * (1 - (1 - job.elapsed / 200) ** 2);
      const previous = 140 * (1 - (1 - (job.elapsed - 20) / 200) ** 2);
      if (player) runtime.push(player, offset(player, job.angle, total - previous));
      if (job.elapsed < 200) runtime.enqueue({ ...task, at: at + 20, job: { ...job, elapsed: job.elapsed + 20 } });
      break;
    }
    case 'galeBurst': {
      const point = { x: runtime.source.x, y: runtime.source.y };
      runtime.emit({ type: 'boss_area_fx', area: circle(point, 55), style: 'wave', terrainOverlay: true });
      runtime.effect(point, 55, job.first
        ? { fx: 'str_freeze', sound: 'ef_icearrow', volume: 0.4, limit: 3 } : { fx: 'str_freeze' });
      break;
    }
  }
}

/** 在共用傷害判定前建立寒冰場地與衝鋒演出。 */
export function impactToyFactoryCue(task: WorkshopImpact, runtime: ToyFactoryRuntime): void {
  const { area, at, handle, skillKey, workshopCue: cue } = task;
  switch (cue?.kind) {
    case 'frostVortex':
      runtime.persist(circle({ x: area.x, y: area.y }, 220), 3200,
        { style: 'vortex', slow: 0.35, damage: { intervalMs: 600, multiplier: 0.45, delayMs: 300 } });
      break;
    case 'galeDash':
      runtime.dash({ x: area.x, y: area.y }, cue.to, 280);
      runtime.emit({ type: 'boss_area_fx', area, style: 'charge', terrainOverlay: true });
      for (let index = 0; index < 3; index++) {
        runtime.enqueue({ type: 'workshop', at: at + ((index + 0.5) / 3) * 280, handle, skillKey,
          job: { kind: 'galeBurst', first: index === 0 } });
      }
      break;
  }
}

/** 玩家確實受擊後才套用冰凍、減速及擊退。 */
export function hitToyFactoryCue(task: WorkshopImpact, runtime: Pick<ToyFactoryRuntime, 'freeze' | 'slow' | 'enqueue'>): void {
  const { handle, at, workshopCue: cue } = task;
  switch (cue?.kind) {
    case 'freeze':
      runtime.freeze(cue.chance);
      break;
    case 'slow':
      runtime.slow(cue.factor, cue.durationMs);
      break;
    case 'frostVortex':
      runtime.slow(0.5, 2400);
      break;
    case 'galeDash':
      runtime.slow(0.4, 2000);
      break;
    case 'windPush':
      runtime.enqueue({ type: 'workshop', at: at + 20, handle,
        job: { kind: 'windPush', angle: cue.angle, elapsed: 20 } });
      break;
  }
}
