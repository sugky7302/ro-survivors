import { advanceTidePillarTask } from '../deep_tide_rift/pillar-runtime';
import { advanceFestivalJob } from '../../modes/festival';
import { advanceKoboldJob } from '../kobold-encounter-runtime';
import { advanceGoblinJob } from '../goblin-encounter-runtime';
import { findEncounterUnit } from './effects';
import { removeTreeWarning } from './warnings';
import { getGoblinRuntime } from './goblin';
import { getKoboldRuntime } from './kobold';
import { getFestivalRuntime } from './festival';
import type { ResolutionFrame, TaskByType, TaskHandlers } from './handlers';

/** 監看或結束潮柱時，同步移除失效的預警與召喚物。 */
function advancePillar(
  task: TaskByType['pillarWatch' | 'pillarEnd'], { brain, tree, host }: ResolutionFrame,
): void {
  advanceTidePillarTask(tree.queue, task, (id) => findEncounterUnit(host.geffen, id),
    (id) => removeTreeWarning(brain, id), (pillar) => host.geffen?.despawnMinion(pillar));
}

export const encounterHandlers = {
  /** 用目前的首領與場地推進哥布林招式。 */
  goblin(task, frame) {
    advanceGoblinJob(task.job, getGoblinRuntime(frame, task));
  },
  /** 讓犬妖小隊共用本次工作的隊形與時間。 */
  kobold(task, frame) {
    advanceKoboldJob(task.job, getKoboldRuntime(frame, task));
  },
  /** 以當前隊友狀態推進節慶招式。 */
  festival(task, frame) {
    advanceFestivalJob(task.job, getFestivalRuntime(frame, task));
  },
  pillarWatch: advancePillar,
  pillarEnd: advancePillar,
} satisfies Partial<TaskHandlers>;
