import type { BossAtomTask } from './boss-atom-queue';
import type { BossBattleState, Brain } from './boss-state';
import type { RuntimeMonster } from '../spawning/wave-spawner';

/** 搶占時只清除被取消工作持有的圖形和視野限制。不得引發到期傷害、回復或召喚。 */
export function cancelTraceTask(
  task: BossAtomTask, brain: Brain, battle: Pick<BossBattleState, 'inkVision'>, monster: RuntimeMonster,
): void {
  const traces = brain.traces;
  if (task.type === 'goblin' && 'traceId' in task.job) traces?.delete(task.job.traceId);
  if (task.type === 'startStroke' || task.type === 'startCorridor') traces?.delete(task.previewId);
  if (task.type === 'clearTraces') {
    for (const id of task.ids) traces?.delete(id);
  }
  if (task.type === 'startCorridor' || task.type === 'moveCorridor') {
    traces?.delete(task.shadeId);
    traces?.delete(task.cleanId);
  }
  if (task.type === 'capturePoint' || task.type === 'shrinkRing' || task.type === 'washVision') {
    traces?.delete(task.traceId);
    if (task.type === 'washVision' && battle.inkVision?.source === monster) battle.inkVision = undefined;
  }
}
