import type { BattleBossArea } from '../battle-state';
import type { BossImpactHost, Point } from './cast';

const THUNDER = { fx: 'str_lightning', sound: 'ef_thunderstorm', volume: 0.3, limit: 4 } as const;
const HAMMER = { sound: 'hammerfall', volume: 0.3, limit: 3 } as const;

/** 計算哥布林招式由起點指向目標的方向。 */
export function goblinDirection(from: Point, to: Point): number {
  return Math.atan2(to.y - from.y, to.x - from.x);
}

/** 將角差限制於正負半圈，供安全缺口判定。 */
export function wrapGoblinAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

/** 沿指向角度取得固定距離的落點。 */
export function offset(point: Point, angle: number, distance: number): Point {
  return { x: point.x + Math.cos(angle) * distance, y: point.y + Math.sin(angle) * distance };
}

/** 依投射物飛行進度取得目前位置。 */
export function interpolateGoblinPoint(from: Point, to: Point, progress: number): Point {
  return { x: from.x + (to.x - from.x) * progress, y: from.y + (to.y - from.y) * progress };
}

/** 建立招式共用的圓形區域。 */
export function circle(point: Point, radius: number): Extract<BattleBossArea, { kind: 'circle' }> {
  return { kind: 'circle', ...point, radius };
}

/** 建立招式共用的直線區域。 */
export function line(point: Point, angle: number, length: number, width: number): Extract<BattleBossArea, { kind: 'line' }> {
  return { kind: 'line', ...point, angle, radius: length, width };
}

/** 以線段兩端的原始距離及方向建立警示。 */
export function goblinSegment(from: Point, to: Point, width: number): ReturnType<typeof line> {
  return line(from, goblinDirection(from, to), Math.hypot(to.x - from.x, to.y - from.y), width);
}

/** 動態槍尖與包圍線段使用原作的端點距離。 */
export function touchesGoblinLine(area: ReturnType<typeof line>, point: Point): boolean {
  const dx = point.x - area.x;
  const dy = point.y - area.y;
  const projected = dx * Math.cos(area.angle) + dy * Math.sin(area.angle);
  const nearest = offset(area, area.angle, Math.min(area.radius, Math.max(0, projected)));
  return Math.hypot(point.x - nearest.x, point.y - nearest.y) < area.width / 2 + 10;
}

/** 播放哥布林的雷擊地面效果及音效。 */
export function goblinThunder(cast: BossImpactHost, point: Point, radius: number, audible = true): void {
  cast.areaEffect(circle(point, radius), 'thunder');
  cast.effect(point, radius, audible ? THUNDER : { fx: THUNDER.fx });
}

/** 在落點播放盾兵煙霧、音效及震動。 */
export function goblinTridentImpact(cast: BossImpactHost, point: Point, radius: number, durationMs = 220, magnitude = 5): void {
  cast.areaEffect(circle(point, radius), 'guards');
  cast.effect(point, radius, {
    fx: 'fx_smoke', ...HAMMER, volume: 0.4, shake: { durationMs, magnitude },
  });
}

/** 在第三階落點播放巫術效果，前導落點另有聲音。 */
export function goblinShamanImpact(cast: BossImpactHost, point: Point, radius: number, audible: boolean): void {
  cast.areaEffect(circle(point, radius), 'shaman');
  if (audible) cast.effect(point, radius, {
    sound: 'ef_soulstrike', volume: 0.4, limit: 3,
    shake: { durationMs: 200, magnitude: Math.min(6, 2 + radius / 50) },
  });
}
