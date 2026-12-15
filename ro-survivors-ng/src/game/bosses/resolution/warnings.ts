import { scheduleTidePillarWarning } from '../deep_tide_rift/pillar-runtime';
import type { Point } from '../cast';
import { bossAtomImpact } from '../boss-atom-impacts';
import { enqueueBossAtom, type BossAtomTask } from '../boss-atom-queue';
import type { BossAttackHost, TreeBinding, Brain, BossBattleState } from '../boss-state';
import { isInsideBossArea } from '../geometry';
import { shadowSmoke } from './effects';

/** 用同一筆可保存的資料建立預警並延遲結算。 */
export function registerTreeWarning(
  brain: Brain, work: Extract<BossAtomTask, { type: 'warn' | 'impact' }>, id: number, endsAt: number,
): void {
  const impact = bossAtomImpact(work.fx);
  brain.warnings.push({ ...work.area, id, endsAt, totalMs: impact.progressMs ?? work.windupMs,
    fx: impact.fx ?? '', tint: impact.tint });
}

/** 移除單一工作擁有的預警。沒有相符 ID 時保持現狀。 */
export function removeTreeWarning(brain: Brain, id: number): boolean {
  for (let i = 0; i < brain.warnings.length; i++) {
    if (brain.warnings[i]!.id !== id) continue;
    brain.warnings.splice(i, 1);
    return true;
  }
  return false;
}

/** 建立預警，並以相同資料登記對應的命中。 */
export function warnTreeAtom(
  battle: Pick<BossBattleState, 'nextWarning'>,
  brain: Brain, tree: TreeBinding, host: BossAttackHost, task: Extract<BossAtomTask, { type: 'warn' }>,
  continuation?: Extract<BossAtomTask, { type: 'actionTimer' }>['continuation'],
): number {
  if (task.requireWalkable &&
      host.bounds.isWalkable?.(task.area.x, task.area.y) === false) return 0;
  if (task.fx === 'shadowCone') shadowSmoke(host, task.area, 42);
  const id = battle.nextWarning++;
  const endsAt = task.at + task.windupMs;
  registerTreeWarning(brain, task, id, endsAt);
  const player = host.dodgeCounter && task.windupMs > 0 && task.multiplier > 0 && !task.skipDamage &&
    task.fx !== 'safe' && host.target();
  const locked = player && isInsideBossArea(task.area, player.x, player.y);
  enqueueBossAtom(tree.queue, { ...task, type: 'impact', at: endsAt, warningId: id,
    ...(locked && { counterOrigin: { x: player.x, y: player.y } }), ...(continuation && { continuation }) });
  if (task.dive) {
    const { stepMs } = task.dive.flight;
    brain.flight = { until: endsAt, elevation: 0, opacity: 1 };
    tree.flightHandle = task.handle;
    enqueueBossAtom(tree.queue, { type: 'trackLanding', at: task.at + stepMs, handle: task.handle,
      warningId: id, elapsed: stepMs });
  }
  if (task.hatch) {
    const { stepMs, egg } = task.hatch;
    enqueueBossAtom(tree.queue, { type: 'watchUnit', at: task.at + stepMs, handle: task.handle,
      warningId: id, unitId: egg, stepMs, endsAt });
  }
  if (task.pillarId !== undefined) scheduleTidePillarWarning(tree.queue, task, id, endsAt);
  return id;
}

/** 移動已顯示的警示及其未來命中。已擷取的快照保留原座標。 */
export function moveTreeWarning(brain: Brain, tree: TreeBinding, id: number, point: Point): void {
  const index = brain.warnings.findIndex((warning) => warning.id === id);
  if (index < 0) return;
  brain.warnings[index] = { ...brain.warnings[index]!, ...point };
  for (let i = 0; i < tree.queue.length; i++) {
    const task = tree.queue[i]!;
    if (task.type !== 'impact' || task.warningId !== id) continue;
    tree.queue[i] = { ...task, area: { ...task.area, ...point } };
    break;
  }
}
