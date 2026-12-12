import type { BossAtom } from '@entities/monster';

import type { BattleBossArea, BattleBossAreaFx, BattleBossTrace, BattleBossTraceArea } from '../../model/battle-state';
import type { BossAtomHost } from '../../model/boss-runtime/boss-atom-queue';
import { bossPath, type BossPath, type Impact, type Point } from '../../model/boss-runtime/cast';
import type { InkJob } from './ink-encounter-queue';
import { CALLIGRAPHY } from './ink-script';
import { inkBezier, inkOffset } from './snake-lord';

const tau = Math.PI * 2;
const ink = { sound: 'ef_poisonattack', volume: 0.35, limit: 3 } as const;
const paths = new WeakMap<readonly Point[], BossPath>();

/** 蛇王已排程工作可操作的戰場狀態。時間及亂數歸屬於原施放。 */
export interface InkRuntime {
  readonly at: number;
  readonly source: Point;
  /** 讀取工作結算時仍有效的目標。 */
  target(): Point | undefined;
  /** 將墨跡生成點限制在場地可走區。 */
  safe(point: Point): Point;
  /** 延用施放的 RNG，最後一筆工作結算後釋放。 */
  random(last: boolean): (() => number) | undefined;
  /** 在工作到期時重播首領姿勢。 */
  pose(): void;
  /** 使用當前戰鬥的通知佇列。 */
  announce(key: string): void;
  /** 發出與命中範圍對應的效果。 */
  effect(point: Point, radius: number, impact: Impact): void;
  /** 登記貼於地形的墨跡效果。 */
  areaEffect(area: BattleBossArea, style: BattleBossAreaFx): void;
  /** 對目前目標結算已確認的命中。 */
  hurt(factor: number): void;
  /** 以結算時的位置判定區域命中。 */
  hit(area: BattleBossArea, factor: number): void;
  /** 依首領最大生命回復。 */
  heal(fraction: number): void;
  /** 只在沒有其他有效的墨染時建立視野限制。 */
  vision(durationMs: number): boolean;
  /** 以原施放者建立附屬怪物。 */
  spawn(defId: string, point: Point): void;
  /** 在原施放柄的佇列登記下一筆工作。 */
  enqueue(at: number, job: InkJob): void;
  /** 分配可隨首領快照復原的墨跡識別碼。 */
  nextTrace(): number;
  /** 以原識別碼更新筆畫，保持畫面的繪製順序。 */
  trace(id: number, style: BattleBossTrace['style'], areas: readonly BattleBossTraceArea[]): void;
  /** 筆畫壽命結束時清除對應的視覺。 */
  clear(id: number): void;
}

/** 單筆預警、筆尖與殘墨都讀取同一條路徑。 */
type Stroke = Extract<InkJob, { kind: 'startStroke' }>['stroke'];

/** 快取可由點陣重建的路徑，讓每 20 ms 的工作共用同一份幾何。 */
function inkPath(points: readonly Point[]): BossPath {
  const cached = paths.get(points);
  if (cached) return cached;
  const path = bossPath(points);
  paths.set(points, path);
  return path;
}

/** 登記草稿及未乾墨跡的識別碼。草稿顯示後才開始繪製。 */
function strokePlan(
  at: number, sketchMs: number, points: Point[],
  details: Omit<Stroke, 'points' | 'inkId'>, host: Pick<InkRuntime, 'enqueue' | 'nextTrace' | 'trace'>,
): void {
  const previewId = host.nextTrace();
  const inkId = host.nextTrace();
  host.trace(previewId, 'ink_sketch', inkPath(points).segments(details.width));
  host.enqueue(at + sketchMs, { kind: 'startStroke', stroke: { ...details, points, inkId }, previewId });
}

/** 依蛇王招式登記墨跡。需要即時目標的工作延到結算時取得座標。 */
export function startInkEncounterAtom(atom: Extract<BossAtom, { type: 'InkEncounter' }>, context: BossAtomHost): void {
  const { handle, now, rng, target } = context;
  const origin = { x: context.source.x, y: context.source.y };
  const schedule = { nextTrace: context.nextTrace, trace: context.trace,
    enqueue: (at: number, job: InkJob) => context.enqueue({ type: 'ink', at, handle, job }) };
  switch (atom.script) {
    case 'venomStrokes':
      context.rememberRandom();
      for (let i = 0; i < 3; i++) schedule.enqueue(now + i * 700, { kind: 'aim', fallback: target, last: i === 2 });
      break;
    case 'snakeCalligraphy':
      context.face(target);
      context.pose(now);
      for (const [i, stroke] of CALLIGRAPHY.entries()) {
        const sketchMs = 1100 + i * 330;
        const points = stroke.map(([x, y]) => ({ x: target.x + x * 300, y: target.y + y * 300 }));
        strokePlan(now, sketchMs, points, { width: 70, paintMs: 260, lingerMs: 900, damage: 2.2,
          residueDamage: 0, quiet: i > 0 }, schedule);
        context.enqueue({ type: 'pose', at: now + sketchMs, handle });
      }
      break;
    case 'serpentineBrush': {
      const angle = Math.atan2(target.y - origin.y, target.x - origin.x);
      const phase = rng() * tau;
      const count = 3 + Math.floor(rng() * 2);
      context.face(target);
      context.pose(now);
      for (let i = 0; i < count; i++) {
        const lane = (i - (count - 1) / 2) * 230;
        const points = Array.from({ length: 11 }, (_, j) =>
          inkOffset(inkOffset(origin, angle, j * 100), angle + Math.PI / 2, lane + 70 * Math.sin(phase + j * 0.8)));
        strokePlan(now, 900, points, { width: 75, paintMs: 700, lingerMs: 3000, damage: 2.2,
          residueDamage: 0.2, quiet: i > 0 }, schedule);
      }
      break;
    }
    case 'livingPainting':
    case 'masterpiece': {
      const master = atom.script === 'masterpiece';
      const style = master ? {
        count: 2, defId: 'ink_serpent', start: 70, end: 260, bend: 90, steps: 12,
        width: 110, sketchMs: 600, paintMs: 700, lingerMs: 800,
      } as const : {
        count: 3, defId: 'ink_snake', start: 60, end: 220, bend: 50, steps: 10,
        width: 55, sketchMs: 500, paintMs: 450, lingerMs: 600,
      } as const;
      const base = rng() * tau;
      context.pose(now);
      for (let i = 0; i < style.count; i++) {
        const angle = base + i * tau / style.count;
        const from = inkOffset(origin, angle, style.start);
        const to = context.safe(inkOffset(origin, angle, style.end));
        const mid = inkOffset({ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }, angle + 1.57, style.bend);
        strokePlan(now, style.sketchMs, inkBezier(from, mid, to, style.steps),
          { width: style.width, paintMs: style.paintMs, lingerMs: style.lingerMs,
            damage: 0, residueDamage: 0, quiet: i > 0 }, schedule);
        schedule.enqueue(now + (style.sketchMs + style.paintMs), { kind: 'spawn', defId: style.defId, point: to });
      }
      break;
    }
    case 'inkSeals': {
      const base = rng() * tau;
      context.pose(now);
      context.announce('battle.announcement.eraseTheSeals');
      context.effect(target, 70, { ...ink, volume: 0.4, limit: 2 });
      for (let i = 0; i < 4; i++) {
        const point = context.safe(inkOffset(target, base + i * tau / 4, 230));
        const traceId = context.nextTrace();
        context.trace(traceId, 'ink_seal', [{ kind: 'circle', ...point, radius: 70 }]);
        schedule.enqueue(now + 20, { kind: 'seal', point, traceId, elapsed: 20, progress: 0 });
      }
      break;
    }
    case 'inkInEyes':
      context.face(target);
      context.rememberRandom();
      context.enqueue({ type: 'warn', at: now, handle, area: { kind: 'circle', ...target, radius: 150 },
        windupMs: 900, multiplier: 0.8, fx: 'inkEyes', pose: false });
      break;
    case 'inkFrame': {
      const traceId = context.nextTrace();
      context.pose(now);
      context.announce('battle.announcement.theCanvasIsClosingIn');
      context.effect(origin, 760, { ...ink, volume: 0.45, limit: 2 });
      context.trace(traceId, 'ink_frame', [{ kind: 'ring', ...origin, radius: 1600, innerRadius: 760 }]);
      schedule.enqueue(now + 20, { kind: 'frame', point: origin, traceId, elapsed: 20 });
      break;
    }
    case 'lastStroke': {
      const points = [target];
      let angle = rng() * tau;
      for (let i = 1; i <= Math.ceil(165 * 7 / 50) + 1; i++) {
        const previous = points[i - 1]!;
        angle += (rng() - 0.5) * 0.7;
        let point = inkOffset(previous, angle, 50);
        if (!context.walkable(point)) {
          angle += Math.PI / 2;
          point = inkOffset(previous, angle, 50);
        }
        points.push(point);
      }
      const shadeId = context.nextTrace();
      const previewId = context.nextTrace();
      const cleanId = context.nextTrace();
      context.trace(shadeId, 'ink_frame', [{ kind: 'ring', ...target, radius: 1600, innerRadius: 0 }]);
      context.trace(previewId, 'ink_sketch', inkPath(points).segments(150));
      context.announce('battle.announcement.followTheCleanStroke');
      context.effect(target, 150, { ...ink, volume: 0.5, limit: 2 });
      context.pose(now);
      schedule.enqueue(now + 1300, { kind: 'startClean', points, previewId, cleanId, shadeId });
      break;
    }
  }
}

/** 命中時才開始墨染倒數。失手時釋放該次施放的亂數。 */
export function inkEyesHit(host: InkRuntime, hit: boolean): void {
  const rng = host.random(true);
  const target = hit ? host.target() : undefined;
  if (!rng || !target || !host.vision(10_000)) return;
  const point = host.safe(inkOffset(target, rng() * tau, 280));
  const traceId = host.nextTrace();
  host.trace(traceId, 'ink_water', [{ kind: 'circle', ...point, radius: 80 }]);
  host.announce('battle.announcement.washTheInkOffInTheWater');
  host.enqueue(host.at + 20, { kind: 'wash', point, traceId, elapsed: 20 });
}

/** 描繪安全筆畫的可走區間。時間到時同時解除墨框。 */
function cleanStroke(job: Extract<InkJob, { kind: 'clean' }>, host: InkRuntime): void {
  if (job.elapsed >= 7000) {
    host.clear(job.cleanId);
    host.clear(job.shadeId);
    return;
  }
  const path = inkPath(job.points);
  const head = Math.min(path.length, Math.max(1, job.elapsed / 7000 * path.length));
  const tail = Math.max(0, head - 420);
  host.trace(job.cleanId, 'ink_clean', path.segments(150, tail, head));
  const target = host.target();
  if (job.elapsed % 500 === 0 && target && path.distanceTo(target, tail, head) > 75) host.hurt(0.5);
  host.enqueue(host.at + 20, { ...job, elapsed: job.elapsed + 20 });
}

/** 推進墨跡及洗墨工作。每筆只在筆尖首次命中時施加主要傷害。 */
export function advanceInkJob(job: InkJob, host: InkRuntime): void {
  const { at } = host;
  switch (job.kind) {
    case 'aim': {
      const rng = host.random(job.last);
      if (!rng) return;
      const target = host.target() ?? job.fallback;
      const angle = rng() * tau;
      const side = rng() < 0.5 ? -1 : 1;
      const points = inkBezier(inkOffset(target, angle, 430), inkOffset(target, angle + Math.PI / 2, side * 230),
        inkOffset(target, angle, -430), 16);
      host.pose();
      strokePlan(at, 900, points, { width: 85, paintMs: 450, lingerMs: 6000, damage: 2,
        residueDamage: 0.25, quiet: false }, host);
      break;
    }
    case 'startStroke': {
      const { stroke } = job;
      host.clear(job.previewId);
      if (!stroke.quiet) host.effect(stroke.points[0]!, stroke.width, ink);
      host.enqueue(at + Math.min(20, stroke.paintMs), { kind: 'paint', stroke, elapsed: 0, hit: false });
      if (stroke.residueDamage > 0) {
        for (let time = 20; time < stroke.lingerMs; time += 500) {
          host.enqueue(at + (stroke.paintMs + time), { kind: 'residue', stroke });
        }
      }
      host.enqueue(at + (stroke.paintMs + stroke.lingerMs), { kind: 'clear', ids: [stroke.inkId] });
      break;
    }
    case 'paint': {
      const { stroke } = job;
      const path = inkPath(stroke.points);
      const elapsed = job.elapsed + Math.min(20, stroke.paintMs - job.elapsed);
      const head = path.length * elapsed / stroke.paintMs;
      const previous = path.length * job.elapsed / stroke.paintMs;
      const target = host.target();
      const hit = !job.hit && stroke.damage > 0 && !!target &&
        path.distanceTo(target, Math.max(0, previous - stroke.width / 2), head) < stroke.width / 2 + 10;
      if (hit) host.hurt(stroke.damage);
      host.trace(stroke.inkId, 'ink_stroke',
        head === path.length ? path.segments(stroke.width) : path.segments(stroke.width, 0, head));
      if (elapsed < stroke.paintMs) {
        host.enqueue(at + Math.min(20, stroke.paintMs - elapsed), { ...job, elapsed, hit: job.hit || hit });
      }
      break;
    }
    case 'residue': {
      const { stroke } = job;
      const target = host.target();
      if (target && inkPath(stroke.points).distanceTo(target) < stroke.width / 2) host.hurt(stroke.residueDamage);
      break;
    }
    case 'clear':
      for (const id of job.ids) host.clear(id);
      break;
    case 'spawn':
      host.spawn(job.defId, job.point);
      break;
    case 'seal': {
      const { point, elapsed, traceId } = job;
      if (elapsed >= 8000) {
        const area = { kind: 'circle', ...point, radius: 126 } as const;
        host.clear(traceId);
        host.areaEffect(area, 'ink_burst');
        host.hit(area, 1.8);
        host.heal(0.025);
        break;
      }
      const target = host.target();
      const inside = target && Math.hypot(target.x - point.x, target.y - point.y) < 70;
      const progress = inside ? job.progress + 20 : Math.max(0, job.progress - 10);
      if (progress >= 1500) {
        host.clear(traceId);
        host.areaEffect({ kind: 'circle', ...point, radius: 70 }, 'wash');
        host.effect(point, 70, { sound: 'magnus', volume: 0.3, limit: 2 });
        break;
      }
      host.trace(traceId, 'ink_seal', [{ kind: 'circle', ...point, radius: 70 * (1 - 0.65 * progress / 1500) }]);
      host.enqueue(at + 20, { ...job, elapsed: elapsed + 20, progress });
      break;
    }
    case 'wash': {
      const { point, elapsed, traceId } = job;
      const target = host.target();
      const reached = target && Math.hypot(target.x - point.x, target.y - point.y) < 80;
      if (reached || !target || elapsed >= 10_000) {
        host.clear(traceId);
        host.vision(0);
        if (reached) {
          host.areaEffect({ kind: 'circle', ...point, radius: 80 }, 'wash');
          host.effect(point, 80, { sound: 'water_spray', volume: 0.4, limit: 2 });
        }
        break;
      }
      if (elapsed % 500 === 0) host.hurt(0.12);
      host.enqueue(at + 20, { ...job, elapsed: elapsed + 20 });
      break;
    }
    case 'frame': {
      const { point, elapsed, traceId } = job;
      if (elapsed >= 15_000) {
        host.clear(traceId);
        break;
      }
      const radius = 760 - 380 * elapsed / 15_000;
      host.trace(traceId, 'ink_frame', [{ kind: 'ring', ...point, radius: 1600, innerRadius: radius }]);
      if (elapsed >= 1000 && elapsed % 500 === 0) {
        const target = host.target();
        if (target && Math.hypot(target.x - point.x, target.y - point.y) > radius) host.hurt(0.35);
      }
      host.enqueue(at + 20, { ...job, elapsed: elapsed + 20 });
      break;
    }
    case 'startClean':
      host.clear(job.previewId);
      cleanStroke({ kind: 'clean', points: job.points, cleanId: job.cleanId, shadeId: job.shadeId, elapsed: 0 }, host);
      break;
    case 'clean':
      cleanStroke(job, host);
      break;
  }
}
