import { ActionEvent } from './events';

/** 預警結束時先發出 OnResolve。是否命中或擊殺由後續的傷害結算決定。 */
export const TimelineEvent = { ...ActionEvent, OnResolve: 'OnResolve' } as const;
/** 允許喚醒接續動作的事件。取消工作不會產生通知。 */
export type TimelineEvent = (typeof TimelineEvent)[keyof typeof TimelineEvent];

const noSteps: readonly never[] = [];

/** 每個節點只能由一個在前的來源喚醒。省略來源時隨施放一起啟動。 */
interface TimelineStep {
  readonly id: string;
  readonly after?: { readonly nodeId: string; readonly signal: TimelineEvent };
}

/** 保存一份定義可重用的接續關係。執行位置與等待時鐘由宿主的工作佇列持有。 */
export class ActionTimeline<Step extends TimelineStep> {
  private readonly nodes = new Map<string, Step>();
  private readonly branches = new Map<string, Partial<Record<TimelineEvent, Step[]>>>();
  readonly initial: readonly Step[];

  /**
   * 依資料順序建立分支。前向參照、重複 ID、無法發出的事件與過深的接續鏈都會被拒絕。
   * 同一來源的各個事件最多各發一次，因此每次施放最多執行一遍所有節點。
   */
  constructor(steps: readonly Step[], accepts: (source: Step, signal: TimelineEvent) => boolean) {
    if (!steps.length || steps.length > 128) throw new Error('動作時間軸需要 1 至 128 個節點。');
    const depths = new Map<string, number>();
    const initial: Step[] = [];
    for (const step of steps) {
      if (this.nodes.has(step.id)) throw new Error(`重複的接續節點：${step.id}`);
      let depth = 1;
      if (step.after) {
        const { nodeId, signal } = step.after;
        const source = this.nodes.get(nodeId);
        if (!source || !accepts(source, signal)) throw new Error(`無效的接續來源或事件：${nodeId} / ${signal}`);
        depth += depths.get(nodeId)!;
        if (depth > 16) throw new Error(`接續深度超過 16 層：${step.id}`);
        const group = this.branches.get(nodeId) ?? {};
        (group[signal] ??= []).push(step);
        this.branches.set(nodeId, group);
      } else {
        initial.push(step);
      }
      this.nodes.set(step.id, step);
      depths.set(step.id, depth);
    }
    this.initial = initial;
  }

  /** 依穩定 ID 檢查讀檔時的工作來源。 */
  source(nodeId: string): Step | undefined {
    return this.nodes.get(nodeId);
  }

  /** 若無接續分支，宿主可省略該工作在存檔中的接續資料。 */
  hasNext(nodeId: string): boolean {
    return this.branches.has(nodeId);
  }

  /** 回傳同一事件的所有接續節點，保留資料中的先後順序。 */
  next(nodeId: string, signal: TimelineEvent): readonly Step[] {
    return this.branches.get(nodeId)?.[signal] ?? noSteps;
  }
}
