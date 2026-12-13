import type { BossAtomTask } from './boss-atom-queue';
import { bossPath, type BossPath, type Point } from './cast';
import type { BattleBossTraceArea } from './telegraph';

const paths = new WeakMap<readonly Point[], BossPath>();

/** 筆畫尚未開始時保留預警與正式軌跡的識別碼，兩者共用同一組點。 */
type StartStroke = Extract<BossAtomTask, { type: 'startStroke' }>;

/** 每條折線只建立一次距離索引。讀檔後首次查詢才重建。 */
export function strokePath(points: readonly Point[]): BossPath {
  const cached = paths.get(points);
  if (cached) return cached;
  const path = bossPath(points);
  paths.set(points, path);
  return path;
}

/** 同時建立預警幾何與接續工作，確保繪製及命中使用同一路徑。 */
export function sketchStroke(
  handle: number, at: number, points: Point[], brush: Omit<StartStroke['stroke'], 'points' | 'inkId'>,
  previewId: number, inkId: number,
): { areas: readonly BattleBossTraceArea[]; task: StartStroke } {
  return {
    areas: strokePath(points).segments(brush.width),
    task: { type: 'startStroke', handle, at, previewId, stroke: { ...brush, points, inkId } },
  };
}

/** 以相同的二次曲線建立預警、筆尖及殘墨使用的路徑。 */
export function strokeBezier(from: Point, control: Point, to: Point, count: number): Point[] {
  return Array.from({ length: count + 1 }, (_, i) => {
    const t = i / count;
    const u = 1 - t;
    return {
      x: u * u * from.x + 2 * u * t * control.x + t * t * to.x,
      y: u * u * from.y + 2 * u * t * control.y + t * t * to.y,
    };
  });
}
