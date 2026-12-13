import { TimelineEvent } from '@engine';
import type { BossTimelineStep } from '../../monsters/boss-trees.schema';
import { bossAtomImpact } from '../boss-atom-impacts';
import { emitBossImpact } from './effects';
import { facePoint } from './movement';
import { enqueueBossAtom } from '../boss-atom-queue';
import type { TreeBinding } from '../boss-state';
import type { Point } from '../cast';
import type { ResolutionFrame, TaskByType } from './handlers';
import { warnTreeAtom } from './warnings';

/** 每次施放共用不可變的定位資料。每個等待分支另存自己的來源節點。 */
type Cast = Pick<TaskByType['actionTimer'], 'at' | 'handle' | 'skillKey'> &
  Omit<TaskByType['actionTimer']['continuation'], 'nodeId'>;

/** 從資料契約推導每個處理函式可使用的欄位。 */
type StepByType = { [Step in BossTimelineStep as Step['type']]: Step };

/** 每個新增節點都必須有處理函式。只有等待與預警會留下可續玩的工作。 */
type StepHandlers = {
  readonly [K in keyof StepByType]: (step: StepByType[K], cast: Cast, frame: ResolutionFrame) => void;
};

/** 後續工作沿用施放時的定位與來源，不保存回呼或場地物件。 */
function continuation(cast: Cast, nodeId: string): TaskByType['actionTimer']['continuation'] {
  const { programId, timelineId, target } = cast;
  return { programId, timelineId, target, nodeId };
}

const handlers: StepHandlers = {
  /** 從本次工作到期時刻重新起算攻擊動畫。 */
  Pose(_step, cast, { brain }) {
    brain.animStart = cast.at;
  },
  /** 面向施放時鎖定的座標。 */
  FaceTarget(_step, cast, { monster }) {
    facePoint(monster, cast.target);
  },
  /** 從正向水平軸開始，依資料指定的數量沿圓周發出特效。 */
  RingEffect(step, { target }, { host }) {
    const impact = bossAtomImpact(step.fx, step.radius);
    for (let index = 0; index < step.count; index++) {
      const angle = index * Math.PI * 2 / step.count;
      emitBossImpact(host, {
        x: target.x + Math.cos(angle) * step.distance, y: target.y + Math.sin(angle) * step.distance,
      }, step.radius, impact);
    }
  },
  /** 即使等待時間為零，也要排在已登記的同時刻工作後面。 */
  Wait(step, cast, { tree }) {
    enqueueBossAtom(tree.queue, {
      type: 'actionTimer', at: cast.at + step.durationMs, handle: cast.handle, skillKey: cast.skillKey,
      continuation: continuation(cast, step.id),
    });
  },
  /** 預警與命中共用鎖定中心。末段僅保留原有命中資料。 */
  Telegraph(step, cast, { battle, brain, tree, host }) {
    const { at, handle, skillKey, target } = cast;
    const hasNext = tree.timelines!.get(cast.programId)!.hasNext(step.id);
    warnTreeAtom(battle, brain, tree, host, {
      type: 'warn', at, handle, skillKey, fx: step.fx ?? 'quiet', pose: step.pose ?? false,
      area: step.innerRadius === undefined
        ? { kind: 'circle', ...target, radius: step.radius }
        : { kind: 'ring', ...target, radius: step.radius, innerRadius: step.innerRadius },
      windupMs: step.windupMs, multiplier: step.multiplier,
    }, hasNext ? continuation(cast, step.id) : undefined);
  },
};

/** 依節點類型分派動作，保留每種節點的參數限制。 */
function dispatch<K extends keyof StepByType>(
  step: StepByType[K] & { type: K }, cast: Cast, frame: ResolutionFrame,
): void {
  handlers[step.type](step, cast, frame);
}

/** 按登記順序啟動分支。若施放者死亡，立即停止其餘動作。 */
function schedule(steps: readonly BossTimelineStep[], cast: Cast, frame: ResolutionFrame): void {
  for (const step of steps) {
    if (frame.monster.dead) return;
    dispatch(step, cast, frame);
  }
}

/** 鎖定本次施放的目標座標，避免玩家移動或後續施放改變尚未結算的分支。 */
export function startTimeline(
  frame: ResolutionFrame, programId: string, timelineId: string, handle: number, target: Point, skillKey?: string,
): void {
  const timeline = frame.tree.timelines!.get(programId)!;
  schedule(timeline.initial, {
    at: frame.host.nowMs, handle, skillKey, programId, timelineId, target: { x: target.x, y: target.y },
  }, frame);
}

/** 在接回舊佇列前驗證來源與版本，避免同名但已改版的技能喚醒不同動作。 */
export function validateContinuations(tree: TreeBinding): void {
  for (const task of tree.queue) {
    if ((task.type !== 'actionTimer' && task.type !== 'impact') || !task.continuation) continue;
    const { programId, timelineId, nodeId } = task.continuation;
    const program = tree.programs.get(programId);
    const step = tree.timelines?.get(programId)?.source(nodeId);
    const expected = task.type === 'actionTimer' ? 'Wait' : 'Telegraph';
    if (program?.root.type !== 'Timeline' || program.root.id !== timelineId || step?.type !== expected) {
      throw new Error(`首領存檔的接續節點不相容：${programId} / ${timelineId} / ${nodeId}`);
    }
  }
}

/** 只喚醒本次施放、同一來源的分支。取消會移除佇列工作，無須另行解除訂閱。 */
export function resumeTimeline(
  task: TaskByType['actionTimer' | 'impact'], frame: ResolutionFrame, signal: TimelineEvent,
): void {
  if (!task.continuation || frame.monster.dead) return;
  const { programId, timelineId, nodeId, target } = task.continuation;
  const steps = frame.tree.timelines!.get(programId)!.next(nodeId, signal);
  if (steps.length) {
    schedule(steps, { programId, timelineId, target, at: task.at, handle: task.handle, skillKey: task.skillKey }, frame);
  }
}
