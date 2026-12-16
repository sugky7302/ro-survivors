import { TimelineEvent } from '@engine';
import { resumeTimeline } from './timeline';
import type { RuntimeMonster } from '../../spawning/wave-spawner';
import type { BossAttackHost, Brain, BossBattleState } from '../boss-state';
import { advanceMotion } from './movement';
import { impactTreeAtom } from './impacts';
import { advanceZonePull } from './zones';
import type { ResolutionFrame, TaskByType, TaskHandlers } from './handlers';
import { trackLanding } from './flight';
import { watchUnit } from './incubation';
import { strokeHandlers } from './strokes';
import { traceZoneHandlers } from './trace-zones';
import { volleyHandlers } from './volleys';
import { encounterHandlers } from './encounters';
import { windupHandlers } from './windups';
import { motionEffectHandlers } from './motion-effects';
import { actionHandlers } from './actions';
import { areaEffectHandlers } from './area-effects';

const handlers: TaskHandlers = {
  ...encounterHandlers,
  ...volleyHandlers,
  ...strokeHandlers,
  ...traceZoneHandlers,
  trackLanding,
  watchUnit,
  ...windupHandlers,
  ...actionHandlers,
  ...motionEffectHandlers,
  ...areaEffectHandlers,
  impact: impactTreeAtom,
  /** 只有從隊首取出的等待工作才能發出自然到期事件。 */
  actionTimer(task, frame) {
    resumeTimeline(task, frame, TimelineEvent.OnExpire);
  },
};

/** 讓工作類別與處理函式的參數保持對應。 */
function dispatch<K extends keyof TaskByType>(task: TaskByType[K] & { type: K }, frame: ResolutionFrame): void {
  handlers[task.type](task, frame);
}

/** 依到期時間逐筆結算。首領死亡後保留其餘工作供取消流程清理。 */
function advanceTreeAtoms(frame: ResolutionFrame): void {
  const { monster, brain, tree, host } = frame;
  // 處理函式可在同一時刻追加或取消工作，每次都要重新讀取隊首。
  while (!monster.dead && tree.queue[0] && tree.queue[0].at <= host.nowMs) {
    const task = tree.queue.shift()!;
    if (brain.motion) advanceMotion(monster, brain, host.bounds, task.at);
    if (brain.zones.length) advanceZonePull(brain, host, task.at);
    dispatch(task, frame);
    // 同次施法可在結算時追加後續工作。最後一段完成才釋放反擊紀錄。
    if (tree.counteredHandles?.has(task.handle) && !tree.queue.some(next => next.handle === task.handle)) {
      tree.counteredHandles.delete(task.handle);
    }
  }
}

/** 先結算到期工作，再將存活首領的移動與牽引推進至目前時間。 */
export function advanceBossTimeline(
  battle: BossBattleState, monster: RuntimeMonster, brain: Brain, host: BossAttackHost,
): void {
  const tree = brain.tree;
  if (tree && tree.queue[0] && tree.queue[0].at <= host.nowMs) {
    advanceTreeAtoms({ battle, monster, brain, tree, host });
  }
  if (!monster.dead) {
    if (brain.motion) advanceMotion(monster, brain, host.bounds, host.nowMs);
    if (brain.zones.length) advanceZonePull(brain, host, host.nowMs);
  }
}
