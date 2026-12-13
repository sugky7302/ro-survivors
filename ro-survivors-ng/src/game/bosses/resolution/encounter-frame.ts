import type { BossAtomTask } from '../boss-atom-queue';
import type { EncounterFrame } from '../boss-state';
import type { ResolutionFrame } from './handlers';

/** 切換到本次工作。回呼會從同一個物件讀取最新的戰況，不可跨工作保留回傳值。 */
export function bindEncounter<Runtime>(
  frame: EncounterFrame<Runtime>, current: ResolutionFrame, task: BossAtomTask,
): Runtime {
  frame.monster = current.monster;
  frame.brain = current.brain;
  frame.tree = current.tree;
  frame.host = current.host;
  frame.task = task;
  return frame.runtime;
}
