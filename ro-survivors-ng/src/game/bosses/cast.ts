import type { BattleBossArea, BattleBossAreaFx, MonsterGroundSprite } from '../events/combat';
import type { BattleBossTraceArea, BattleBossZone, BossWarningTint } from './telegraph';

/** 代表招式落點或地圖位置，使用場景像素。 */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** 在指定位置播放既有畫面或音效素材。 */
export interface Impact {
  readonly fx?: string;
  readonly sprite?: { readonly id: string; readonly scale: number; readonly playbackRate: number };
  readonly groundSprite?: MonsterGroundSprite & { readonly id: string };
  readonly sound?: string;
  readonly volume?: number;
  readonly limit?: number;
  readonly shake?: { readonly durationMs: number; readonly magnitude: number };
}

/** 組合命中演出及地面預警樣式。 */
export interface AreaImpact extends Impact {
  readonly areaFx?: BattleBossAreaFx;
  readonly tint?: BossWarningTint;
  readonly progressMs?: number;
}

/** 固定傷害，或按玩家最大生命值計算的傷害。 */
export type BossDamage = number | { readonly maxHpFraction: number };

/** 持續區域每次命中的效果與位移限制。 */
export interface PersistentArea {
  readonly style: BattleBossZone['style'];
  readonly slow?: number;
  readonly damage?: { readonly intervalMs: number; readonly multiplier: number; readonly delayMs?: number };
  readonly pull?: { readonly speed: number; readonly innerRadius: number };
}

/** 供首領腳本追蹤生命值與位置的召喚物。 */
export interface BossMinion extends Point {
  hp: number;
  maxHp: number;
  dead: boolean;
}

/** 圓形預警與圓形碰撞共用的範圍。 */
export type CircleArea = Extract<BattleBossArea, { kind: 'circle' }>;

/** 讓招式發出地面效果及命中演出。 */
export interface BossImpactHost {
  areaEffect(area: BattleBossArea, style: BattleBossAreaFx): void;
  effect(point: Point, radius: number, impact: Impact): void;
}

/** 播放金色地面效果。前導命中另播放金幣音效與震動。 */
export function goldBurst(cast: BossImpactHost, point: Point, radius: number, audible = true): void {
  cast.areaEffect({ kind: 'circle', ...point, radius }, 'gold');
  if (audible) {
    cast.effect(point, radius, {
      sound: 'ef_coin', volume: 0.4, limit: 4, shake: { durationMs: 200, magnitude: Math.min(6, 2 + radius / 50) },
    });
  }
}

/** 提供沿路徑的距離查詢及碰撞區段。 */
export interface BossPath {
  readonly length: number;
  distanceTo(point: Point, from?: number, to?: number): number;
  segments(width: number, from?: number, to?: number): readonly BattleBossTraceArea[];
}

/** 以沿折線的距離切出同一段碰撞範圍及預警。 */
export function bossPath(points: readonly Point[]): BossPath {
  let length = 0;
  const links = points.slice(0, -1).flatMap((start, index) => {
    const end = points[index + 1]!;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const size = Math.hypot(dx, dy);
    if (size === 0) return [];
    const begin = length;
    length += size;
    return [{ start, begin, size, dx: dx / size, dy: dy / size, angle: Math.atan2(dy, dx) }];
  });

  /** 把指定距離區間對應到有交集的折線區段。 */
  function slice(from: number, to: number) {
    return links.flatMap((link) => {
      const start = Math.max(from - link.begin, 0);
      const end = Math.min(to - link.begin, link.size);
      return end > start ? [{ link, start, end }] : [];
    });
  }

  return {
    length,
    distanceTo: (point, from = 0, to = length) => {
      let distance = Infinity;
      for (const { link, start, end } of slice(from, to)) {
        const { dx, dy } = link;
        const x = point.x - link.start.x;
        const y = point.y - link.start.y;
        const along = Math.max(start, Math.min(end, x * dx + y * dy));
        distance = Math.min(distance, Math.hypot(x - along * dx, y - along * dy));
      }
      return distance;
    },
    segments: (width, from = 0, to = length) => slice(from, to).map(({ link, start, end }) => ({
      kind: 'line',
      x: link.start.x + link.dx * start, y: link.start.y + link.dy * start,
      angle: link.angle, radius: end - start, width,
    })),
  };
}
