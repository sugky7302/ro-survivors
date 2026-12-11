import type { BattleBossArea, BattleBossAreaFx } from '../battle-state';
import type { BossAtomTask } from './boss-atom-queue';
import type { AreaImpact, Impact, Point } from './cast';
import { festivalCircle, festivalLine, festivalOffset } from './festival-encounter-atoms';
import type { FestivalCue, FestivalJob } from './festival-encounter-queue';
import { isInsideBossArea } from './geometry';

const fire = { sound: 'ef_firehit', volume: 0.35, limit: 4 } as const;
const flour = { areaFx: 'flour', sound: 'hammerfall', volume: 0.25, limit: 3 } as const;
const turn = 2 * Math.PI;

/** 節慶排程結算時可查詢的場地、搭檔與首領動作。 */
export interface FestivalRuntime {
  readonly at: number;
  readonly source: Point;
  target(): Point | undefined;
  safe(point: Point): Point;
  random(last: boolean): (() => number) | undefined;
  peer(last: boolean): Point | undefined;
  dash(point: Point, durationMs: number): void;
  projectile(from: Point, to: Point, radius: number, durationMs: number, height: number, style: 'mochi' | 'peach', spin: number): void;
  warn(warning: Omit<Extract<BossAtomTask, { type: 'warn' }>, 'type' | 'at' | 'handle' | 'skillKey'>): void;
  enqueue(at: number, job: FestivalJob): void;
  persistMochi(area: Extract<BattleBossArea, { kind: 'circle' }>): void;
  slow(factor: number, durationMs: number): void;
  areaEffect(area: BattleBossArea, style: BattleBossAreaFx): void;
  effect(point: Point, radius: number, impact: Impact): void;
}

/** 樹木命中依落點的實際半徑計算震動。 */
export function festivalWoodImpact(radius: number): AreaImpact {
  return { areaFx: 'wood', sound: 'hammerfall', volume: 0.35, limit: 3,
    shake: { durationMs: 200, magnitude: Math.min(6, 2 + radius / 45) } };
}

/** 在木屑的實際落點播放地面特效。前導落點同時播放音效。 */
export function festivalWoodBurst(
  host: Pick<FestivalRuntime, 'areaEffect' | 'effect'>, point: Point, radius: number, audible: boolean,
): void {
  host.areaEffect(festivalCircle(point, radius), 'wood');
  if (audible) host.effect(point, radius, festivalWoodImpact(radius));
}

/** 在工作到期時重新鎖定目標或搭檔。以工作建立當下的時間登記預警。 */
export function advanceFestivalJob(job: FestivalJob, host: FestivalRuntime): void {
  switch (job.kind) {
    case 'dash':
      host.dash(job.to, job.durationMs);
      break;
    case 'crackerAim':
    case 'cakeAim': {
      const target = host.target() ?? job.fallback;
      const point = { x: target.x + job.dx, y: target.y + job.dy };
      const firecracker = job.kind === 'crackerAim';
      const radius = firecracker ? 60 : 62;
      host.warn({ area: festivalCircle(point, radius), windupMs: 1000, multiplier: firecracker ? 1.5 : 1.6,
        fx: firecracker ? 'quiet' : 'cakeRain', pose: false,
        cue: firecracker ? { kind: 'firecracker', point, radius, index: job.index, audible: true } : { kind: 'cake', point, radius } });
      break;
    }
    case 'rootAim':
      host.warn({ area: festivalCircle(host.target() ?? job.fallback, 70), windupMs: 800,
        multiplier: 1.6, fx: job.first ? 'wood' : 'woodQuiet', pose: false });
      break;
    case 'thornRing': {
      const point = { x: host.source.x, y: host.source.y };
      host.warn({ area: { kind: 'ring', ...point, radius: 230, innerRadius: job.innerRadius },
        windupMs: 700, multiplier: 1.6, fx: 'woodQuiet', pose: false,
        cue: { kind: 'woodBurst', point, radius: 230 * 0.6, audible: false, delayMs: 0 } });
      break;
    }
    case 'stickyMochi': {
      const rng = host.random(job.index === 4);
      if (!rng) break;
      const target = host.target() ?? job.fallback;
      const angle = rng() * turn;
      const point = host.safe(job.index === 0 ? target : festivalOffset(target, angle, 60 + rng() * 230));
      const start = { x: host.source.x, y: host.source.y };
      host.projectile(start, point, 13, 1100, 220, 'mochi', 0.01);
      host.warn({ area: festivalCircle(point, 85), windupMs: 1100, multiplier: 1.6,
        fx: job.index === 0 ? 'flour' : 'flourQuiet', pose: false, cue: { kind: 'stickyMochi' } });
      break;
    }
    case 'mochiPass': {
      const origin = { x: host.source.x, y: host.source.y };
      const partner = host.peer(job.index === 2) ?? { x: origin.x + (job.fallback.x - origin.x) * 1.6,
        y: origin.y + (job.fallback.y - origin.y) * 1.6 };
      const [from, to] = job.index % 2 === 0 ? [origin, partner] : [partner, origin];
      const length = Math.max(60, Math.hypot(to.x - from.x, to.y - from.y));
      host.projectile(from, to, 13, 1000, 90, 'mochi', 0.008);
      host.warn({ area: festivalLine(from, Math.atan2(to.y - from.y, to.x - from.x), length, 110),
        windupMs: 1000, multiplier: 2, fx: 'quiet', pose: false, cue: { kind: 'mochiPass', from, to, first: job.index === 0 } });
      break;
    }
    case 'woodBurst':
      festivalWoodBurst(host, job.point, job.radius, job.audible);
      break;
    case 'stickyTick': {
      const target = host.target();
      if (target && isInsideBossArea(festivalCircle(job.point, job.radius), target.x, target.y)) host.slow(0.45, 400);
      break;
    }
  }
}

/** 依原有順序先播放命中效果，再讓預警的傷害結算。 */
export function executeFestivalCue(cue: FestivalCue, area: BattleBossArea, host: FestivalRuntime): void {
  switch (cue.kind) {
    case 'firecracker': {
      const fx = `str_firehit${1 + cue.index % 3}`;
      host.effect(area.kind === 'circle' ? area : cue.point, cue.radius, cue.audible ? { ...fire, fx } : { fx });
      break;
    }
    case 'cake':
      host.areaEffect(festivalCircle(cue.point, cue.radius), 'flour');
      break;
    case 'woodBurst':
      if (cue.delayMs > 0) host.enqueue(host.at + cue.delayMs,
        { kind: 'woodBurst', point: cue.point, radius: cue.radius, audible: cue.audible });
      else festivalWoodBurst(host, cue.point, cue.radius, cue.audible);
      break;
    case 'mochiPass':
      host.areaEffect(festivalCircle(cue.to, 110), 'flour');
      host.areaEffect(festivalCircle({ x: (cue.from.x + cue.to.x) / 2, y: (cue.from.y + cue.to.y) / 2 }, 88), 'flour');
      if (cue.first) host.effect(cue.to, 110, flour);
      break;
    case 'stickyMochi':
      if (area.kind !== 'circle') return;
      host.persistMochi(area);
      for (let delayMs = 0; delayMs < 5000; delayMs += 250) {
        host.enqueue(host.at + delayMs, { kind: 'stickyTick', point: { x: area.x, y: area.y }, radius: area.radius });
      }
      break;
  }
}
