import { enqueueBossAtom } from '../boss-atom-queue';
import { bossAtomImpact } from '../boss-atom-impacts';
import type { Point } from '../cast';
import { emitBossImpact } from './effects';
import type { ResolutionFrame, TaskByType } from './handlers';
import { clampToMap, walkableLanding } from './movement';
import { moveTreeWarning } from './warnings';

/** 追蹤期間同步移動預警與判定。鎖定之後只在指定時刻調整施放者的落地位置。 */
export function trackLanding(task: TaskByType['trackLanding'], { monster, brain, tree, host }: ResolutionFrame): void {
  const { warningId, elapsed } = task;
  const work = tree.queue.find((work) => work.type === 'impact' && work.warningId === warningId);
  if (work?.type !== 'impact' || !work.dive || work.area.kind !== 'circle') return;
  const { flight, fallback } = work.dive;
  const { stepMs } = flight;
  let point: Point = work.area;
  if (elapsed < flight.trackMs) {
    const aim = host.target() ?? fallback;
    const fraction = stepMs / flight.responseMs;
    point = { x: point.x + (aim.x - point.x) * fraction, y: point.y + (aim.y - point.y) * fraction };
    moveTreeWarning(brain, tree, warningId, point);
  }
  const climb = Math.min(1, elapsed / flight.climbMs);
  const descent = Math.max(0, Math.min(1, (elapsed - (work.windupMs - flight.descentMs)) / flight.descentMs));
  if (elapsed === work.windupMs - flight.landBeforeMs) {
    Object.assign(monster, clampToMap(host.bounds, walkableLanding(host.bounds, monster, point)));
  }
  brain.flight = { until: work.at, elevation: flight.height * climb * (1 - descent),
    opacity: 1 - flight.fade * climb * (1 - descent) };
  if (elapsed + stepMs < work.windupMs) {
    enqueueBossAtom(tree.queue, { ...task, at: task.at + stepMs, elapsed: elapsed + stepMs });
  }
}

/** 預警完成時解除飛行顯示。落地演出先於震動及傷害。 */
export function finishLanding({ area }: TaskByType['impact'], { brain, tree, host }: ResolutionFrame): void {
  tree.flightHandle = undefined;
  brain.flight = undefined;
  emitBossImpact(host, { x: area.x, y: area.y }, area.radius, bossAtomImpact('dust', area.radius));
}
