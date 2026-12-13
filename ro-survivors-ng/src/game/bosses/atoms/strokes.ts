import { corridorSteps, STROKE_STEP_MS, strokePaths } from '../../monsters/boss-strokes';
import type { BossAtomHost, BossAtomTask } from '../boss-atom-queue';
import type { Point } from '../cast';
import { fieldAngle, fieldCircle, fieldOffset } from '../geometry';
import { sketchStroke, strokeBezier, strokePath } from '../stroke-path';
import type { BossAtomHandlers } from './handlers';

const turn = Math.PI * 2;

/** 只允許建立軌跡、鎖定幾何和排程。實際傷害與召喚由工作到期時判斷。 */
type StrokeHost = Pick<BossAtomHost, 'now' | 'handle' | 'source' | 'target' | 'rng' | 'rememberRandom'
  | 'safe' | 'walkable' | 'trace' | 'nextTrace' | 'enqueue'>;

/** 一組同步預告的筆畫只在第一筆播放音效，後續各筆仍獨立判定命中。 */
function preview(
  host: StrokeHost, at: number, points: Point[],
  brush: Omit<Extract<BossAtomTask, { type: 'startStroke' }>['stroke'], 'points' | 'inkId'>, index: number,
): void {
  const plan = sketchStroke(host.handle, at, points, index ? { ...brush, sound: undefined } : brush,
    host.nextTrace(), host.nextTrace());
  host.trace(plan.task.previewId, 'ink_sketch', plan.areas);
  host.enqueue(plan.task);
}

export const strokeHandlers = {
  /** 保留亂數流。每次預警開始時才重新瞄準並決定彎曲方向。 */
  AimedStrokes(atom, host) {
    host.rememberRandom();
    for (let i = 0; i < atom.count; i++) {
      host.enqueue({ type: 'aimStroke', at: host.now + i * atom.intervalMs, handle: host.handle,
        fallback: host.target, curve: atom.curve });
    }
  },

  /** 以目標為圖樣原點，逐筆延遲起手。每筆開始後才登記同時刻的姿勢。 */
  PathPattern(atom, host) {
    for (const [i, stroke] of strokePaths(atom.pattern).entries()) {
      const at = host.now + (atom.sketchMs + i * atom.intervalMs);
      const points = stroke.map(([x, y]) => ({ x: host.target.x + x * atom.scale, y: host.target.y + y * atom.scale }));
      preview(host, at, points, atom.brush, i);
      host.enqueue({ type: 'pose', at, handle: host.handle });
    }
  },

  /** 各列共用同一個正弦波相位。先抽相位再抽筆數，以保留重播順序。 */
  WaveStrokes(atom, host) {
    const angle = fieldAngle(host.source, host.target);
    const phase = host.rng() * turn;
    const count = atom.minLanes + Math.floor(host.rng() * (atom.maxLanes - atom.minLanes + 1));
    for (let i = 0; i < count; i++) {
      const lane = (i - (count - 1) / 2) * atom.spacing;
      const points = Array.from({ length: atom.steps + 1 }, (_, j) =>
        fieldOffset(fieldOffset(host.source, angle, j * atom.stride), angle + Math.PI / 2,
          lane + atom.amplitude * Math.sin(phase + j * atom.phaseStep)));
      preview(host, host.now + atom.sketchMs, points, atom.brush, i);
    }
  },

  /** 各曲線從施放者向外延伸。先鎖定可通行的終點，畫完時再次確認召喚位置。 */
  RadialSummon(atom, host) {
    const base = host.rng() * turn;
    for (let i = 0; i < atom.count; i++) {
      const angle = base + i * turn / atom.count;
      const from = fieldOffset(host.source, angle, atom.start);
      const to = host.safe(fieldOffset(host.source, angle, atom.end));
      const mid = fieldOffset({ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }, angle + atom.bendAngle, atom.bend);
      preview(host, host.now + atom.sketchMs, strokeBezier(from, mid, to, atom.steps), atom.brush, i);
      host.enqueue({ type: 'spawnAt', at: host.now + (atom.sketchMs + atom.brush.paintMs),
        handle: host.handle, defId: atom.minionId, point: to });
    }
  },

  /** 以目標為中心放置可佔領的標記。每個標記獨立保存進度與到期時間。 */
  CapturePoints(atom, host) {
    const base = host.rng() * turn;
    for (let i = 0; i < atom.count; i++) {
      const point = host.safe(fieldOffset(host.target, base + i * turn / atom.count, atom.distance));
      const traceId = host.nextTrace();
      host.trace(traceId, 'ink_seal', [fieldCircle(point, atom.seal.radius)]);
      host.enqueue({ type: 'capturePoint', at: host.now + STROKE_STEP_MS, handle: host.handle,
        point, traceId, elapsed: STROKE_STEP_MS, progress: 0, seal: atom.seal });
    }
  },

  /** 安全圈中心固定在施放當下的首領位置。 */
  ShrinkingRing(atom, host) {
    const traceId = host.nextTrace();
    const point = { x: host.source.x, y: host.source.y };
    host.trace(traceId, 'ink_frame', [{ kind: 'ring', ...point, radius: atom.ring.outer, innerRadius: atom.ring.start }]);
    host.enqueue({ type: 'shrinkRing', at: host.now + STROKE_STEP_MS, handle: host.handle,
      point, traceId, elapsed: STROKE_STEP_MS, ring: atom.ring });
  },

  /** 先預告整條安全路徑。遇到不可通行的點時轉九十度再取樣一次。 */
  MovingCorridor(atom, host) {
    const points = [host.target];
    let angle = host.rng() * turn;
    const steps = corridorSteps(atom.speed, atom.corridor.durationMs, atom.stride);
    for (let i = 0; i < steps; i++) {
      const previous = points[i]!;
      angle += (host.rng() - 0.5) * atom.turn;
      let point = fieldOffset(previous, angle, atom.stride);
      if (!host.walkable(point)) {
        angle += Math.PI / 2;
        point = fieldOffset(previous, angle, atom.stride);
      }
      points.push(point);
    }
    const shadeId = host.nextTrace();
    const previewId = host.nextTrace();
    const cleanId = host.nextTrace();
    host.trace(shadeId, 'ink_frame', [{ kind: 'ring', ...host.target, radius: atom.outer, innerRadius: 0 }]);
    host.trace(previewId, 'ink_sketch', strokePath(points).segments(atom.corridor.width));
    host.enqueue({ type: 'startCorridor', at: host.now + atom.sketchMs, handle: host.handle,
      points, previewId, cleanId, shadeId, corridor: atom.corridor });
  },
} satisfies Partial<BossAtomHandlers<StrokeHost>>;
