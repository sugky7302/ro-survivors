import { enqueueBossAtom, type BossAtomTask } from '../../model/boss-runtime/boss-atom-queue';
import type { RuntimeMonster } from '../../model/spawning/wave-spawner';

/** 潮柱檢查與退場所保存的既有工作。 */
type TidePillarTask = Extract<BossAtomTask, { type: 'pillarWatch' | 'pillarEnd' }>;

/** 保留預警、命中與潮柱退場的原有到期順序。 */
export function scheduleTidePillarWarning(
  queue: BossAtomTask[], task: Extract<BossAtomTask, { type: 'warn' }>, warningId: number, endsAt: number,
): void {
  if (task.pillarId === undefined) return;
  const job = { handle: task.handle, pillarId: task.pillarId };
  enqueueBossAtom(queue, { ...job, type: 'pillarWatch', at: Math.min(task.at + 20, endsAt), warningId, endsAt });
  enqueueBossAtom(queue, { ...job, type: 'pillarEnd', at: endsAt + 20 });
}

/** 以已保存的實體 ID 追蹤潮柱。若潮柱被擊破，撤銷同一預警的命中。 */
export function advanceTidePillarTask(
  queue: BossAtomTask[],
  task: TidePillarTask,
  findPillar: (id: number) => RuntimeMonster | undefined,
  removeWarning: (id: number) => void,
  despawn: (pillar: RuntimeMonster) => void,
): void {
  const pillar = findPillar(task.pillarId);
  if (task.type === 'pillarEnd') {
    if (pillar) despawn(pillar);
    return;
  }
  if (!pillar || pillar.dead) {
    removeWarning(task.warningId);
    const index = queue.findIndex((work) => work.type === 'impact' && work.warningId === task.warningId);
    if (index >= 0) queue.splice(index, 1);
  } else if (task.at < task.endsAt) {
    enqueueBossAtom(queue, { ...task, at: Math.min(task.at + 20, task.endsAt) });
  }
}

/** 即使舊預警已進入命中佇列，失效的潮柱仍無法造成傷害。 */
export function tidePillarBlocksImpact(pillar: Pick<RuntimeMonster, 'dead'> | undefined): boolean {
  return pillar?.dead !== false;
}
