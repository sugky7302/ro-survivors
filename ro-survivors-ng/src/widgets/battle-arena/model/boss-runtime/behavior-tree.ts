import type { BossTreeAction, BossTreeCondition, BossTreeNode } from '@entities/monster';

export const TreeStatus = { Ready: 0, Success: 1, Failure: 2, Running: 3 } as const;
/** 一次節點推進的結果。Ready 僅供執行器內部標記。 */
export type TreeStatus = (typeof TreeStatus)[keyof typeof TreeStatus];

/** 戰鬥頁的查詢與動作介面。查詢與啟動資格不可消耗亂數或改變戰況。 */
export interface BossTreeHost {
  readonly now: number;
  readonly phase: number;
  random(): number;
  condition(node: BossTreeCondition): boolean;
  canStart(node: BossTreeAction): boolean;
  start(node: BossTreeAction): number;
  pending(handle: number): boolean;
  cancel(handle: number): void;
  holdMovement(): void;
}

/** 與版號固定的節點表一起保存。負數代表未使用的計時器。 */
export interface TreeSnapshot {
  readonly states: number[];
  readonly cursors: number[];
  readonly timers: number[];
  readonly handles: number[];
  readonly once: number[];
}

/** 取得每個節點的密集索引。載入時配置，執行時重用。 */
export class BossTree {
  readonly ids = new Map<BossTreeNode, number>();
  readonly root: BossTreeNode;

  /** 在載入樹時建立連續索引。 */
  constructor(root: BossTreeNode) {
    this.root = root;
    this.index(root);
  }

  /** 依樹的資料順序索引。 */
  private index(node: BossTreeNode): void {
    this.ids.set(node, this.ids.size);
    if ('children' in node) for (const child of node.children) this.index(child);
    if ('child' in node) this.index(node.child);
  }
}

/** 每隻首領的執行游標。每步重用候選緩衝區和狀態。 */
export class BossTreeState {
  private readonly states: Uint8Array;
  private readonly cursors: Uint8Array;
  private readonly timers: Float64Array;
  private readonly handles: Float64Array;
  private readonly once: Float64Array;
  private readonly candidates = new Uint8Array(16);
  private readonly seenAt: Float64Array;
  private readonly conditionResult: Uint8Array;
  private tickId = 0;

  /** 建立或還原首領的固定長度狀態。 */
  constructor(private readonly tree: BossTree, saved?: TreeSnapshot) {
    const size = tree.ids.size;
    if (saved && [saved.states, saved.cursors, saved.timers, saved.handles, saved.once].some((v) => v.length !== size)) {
      throw new Error('首領行為樹快照的節點數不同。');
    }
    this.seenAt = new Float64Array(size);
    this.conditionResult = new Uint8Array(size);
    this.states = saved ? Uint8Array.from(saved.states) : new Uint8Array(size);
    this.cursors = saved ? Uint8Array.from(saved.cursors) : new Uint8Array(size);
    this.timers = saved ? Float64Array.from(saved.timers) : new Float64Array(size).fill(-1);
    this.handles = saved ? Float64Array.from(saved.handles) : new Float64Array(size);
    this.once = saved ? Float64Array.from(saved.once) : new Float64Array(size).fill(-1);
  }

  /** 評估根節點一次。終態後清理本輪游標，保留冷卻和一次性紀錄。 */
  tick(host: BossTreeHost): TreeStatus {
    this.tickId++;
    const result = this.step(this.tree.root, host);
    if (result !== TreeStatus.Running) this.clear(this.tree.root, host);
    return result;
  }

  /** 保存所有節點持久狀態。 */
  capture(): TreeSnapshot {
    return { states: [...this.states], cursors: [...this.cursors], timers: [...this.timers],
      handles: [...this.handles], once: [...this.once] };
  }

  /** 停止已登記的持續動作並重置本輪執行。 */
  cancel(host: BossTreeHost): void {
    this.clear(this.tree.root, host);
  }

  /** 清理暫態。只中止仍執行中的動作。 */
  private clear(node: BossTreeNode, host: BossTreeHost): void {
    const index = this.tree.ids.get(node)!;
    if (this.states[index] === TreeStatus.Ready) return;
    if (node.type === 'Action' && this.states[index] === TreeStatus.Running && this.handles[index]! > 0) {
      host.cancel(this.handles[index]!);
    }
    this.states[index] = TreeStatus.Ready;
    this.cursors[index] = 0;
    this.handles[index] = 0;
    if (node.type !== 'Decorator' || node.kind !== 'Cooldown') this.timers[index] = -1;
    if ('children' in node) for (const child of node.children) this.clear(child, host);
    if ('child' in node) this.clear(node.child, host);
  }

  /** 快速判定分支能否搶占。只有純條件及葉的啟動資格會預先執行。 */
  private eligible(node: BossTreeNode, host: BossTreeHost): boolean {
    if (node.type === 'Condition') return this.condition(node, host);
    if (node.type === 'Action') return node.kind === 'Wait' || host.canStart(node);
    if (node.type === 'Sequence') {
      for (const child of node.children) {
        if (!this.eligible(child, host)) return false;
        if (child.type !== 'Condition') break;
      }
    }
    if (node.type === 'Decorator') {
      const i = this.tree.ids.get(node)!;
      if (node.kind === 'Cooldown' && this.timers[i]! > host.now) return false;
      if (node.kind === 'Once' && this.once[i] === (node.scope === 'spawn' ? 0 : host.phase)) return false;
      if (node.kind !== 'Inverter') return this.eligible(node.child, host);
    }
    return true;
  }

  /** 讓同一步的搶占查詢與正式走訪共用一次純條件計算。 */
  private condition(node: BossTreeCondition, host: BossTreeHost): boolean {
    const i = this.tree.ids.get(node)!;
    if (this.seenAt[i] !== this.tickId) {
      this.seenAt[i] = this.tickId;
      this.conditionResult[i] = Number(host.condition(node));
    }
    return this.conditionResult[i] === 1;
  }

  /** 保存結果以便序列、平行與裝飾節點跨步繼續。 */
  private step(node: BossTreeNode, host: BossTreeHost): TreeStatus {
    const i = this.tree.ids.get(node)!;
    let result: TreeStatus;
    switch (node.type) {
      case 'Condition': result = this.condition(node, host) ? TreeStatus.Success : TreeStatus.Failure; break;
      case 'Action': result = this.action(node, i, host); break;
      case 'Decorator': result = this.decorate(node, i, host); break;
      case 'Selector': result = this.select(node, i, host); break;
      case 'Sequence': {
        result = TreeStatus.Success;
        for (let child = this.cursors[i]!; child < node.children.length; child++) {
          this.cursors[i] = child;
          result = this.step(node.children[child]!, host);
          if (result !== TreeStatus.Success) break;
        }
        break;
      }
      case 'Parallel': {
        result = TreeStatus.Success;
        for (const child of node.children) {
          const previous = this.states[this.tree.ids.get(child)!];
          const status = previous === TreeStatus.Success ? previous : this.step(child, host);
          if (status === TreeStatus.Failure) {
            for (const pending of node.children) this.clear(pending, host);
            result = status;
            break;
          }
          if (status === TreeStatus.Running) result = status;
        }
        break;
      }
    }
    this.states[i] = result;
    return result;
  }

  /** 均勻抽一個已就緒的葉。優先選擇器先取消受搶占的動作。 */
  private select(node: Extract<BossTreeNode, { type: 'Selector' }>, i: number, host: BossTreeHost): TreeStatus {
    const previous = this.cursors[i]!;
    const running = this.states[i] === TreeStatus.Running;
    if (node.policy === 'uniformReady') {
      if (running) return this.step(node.children[previous]!, host);
      let count = 0;
      for (let j = 0; j < node.children.length; j++) {
        if (this.eligible(node.children[j]!, host)) this.candidates[count++] = j;
      }
      if (!count) return TreeStatus.Failure;
      const choice = this.candidates[Math.floor(host.random() * count)]!;
      this.cursors[i] = choice;
      return this.step(node.children[choice]!, host);
    }
    for (let j = 0; j < node.children.length; j++) {
      const child = node.children[j]!;
      if (running && j < previous && !this.eligible(child, host)) continue;
      if (running && j < previous) this.clear(node.children[previous]!, host);
      const status = this.step(child, host);
      if (status !== TreeStatus.Failure) {
        this.cursors[i] = j;
        return status;
      }
      this.clear(child, host);
    }
    return TreeStatus.Failure;
  }

  /** 等待節點使用模擬時鐘。技能節點可等待所有已登記工作或立即放行。 */
  private action(node: BossTreeAction, i: number, host: BossTreeHost): TreeStatus {
    const running = this.states[i] === TreeStatus.Running;
    if (node.kind === 'Wait') {
      if (!running) this.timers[i] = host.now + node.durationMs;
      if (host.now >= this.timers[i]!) return TreeStatus.Success;
      if (node.holdMovement) host.holdMovement();
      return TreeStatus.Running;
    }
    if (!running && !host.canStart(node)) return TreeStatus.Failure;
    const handle = running ? this.handles[i]! : host.start(node);
    if (handle < 0) return TreeStatus.Failure;
    this.handles[i] = handle;
    const waits = !('join' in node) || node.join === 'finished';
    if (waits && handle > 0 && host.pending(handle)) {
      if (node.kind === 'Move') host.holdMovement();
      return TreeStatus.Running;
    }
    return TreeStatus.Success;
  }

  /** 推進一個裝飾節點。間隔為零的重複最多每步完成一次。 */
  private decorate(
    node: Extract<BossTreeNode, { type: 'Decorator' }>, i: number, host: BossTreeHost,
  ): TreeStatus {
    const running = this.states[i] === TreeStatus.Running;
    const scope = node.kind === 'Once' && node.scope === 'phase' ? host.phase : 0;
    if (node.kind === 'Chance' && !running && host.random() >= node.probability) return TreeStatus.Failure;
    if (node.kind === 'Cooldown' && !running && host.now < this.timers[i]!) return TreeStatus.Failure;
    if (node.kind === 'Once' && this.once[i] === scope) return TreeStatus.Failure;
    if (node.kind === 'Repeat' && host.now < this.timers[i]!) return TreeStatus.Running;
    if (node.kind === 'TimeLimit') {
      if (!running) this.timers[i] = host.now + node.durationMs;
      if (host.now >= this.timers[i]!) {
        this.clear(node.child, host);
        return TreeStatus.Failure;
      }
    }
    const result = this.step(node.child, host);
    if (node.kind === 'Inverter') {
      return result === TreeStatus.Running ? result : result === TreeStatus.Success ? TreeStatus.Failure : TreeStatus.Success;
    }
    if (node.kind === 'Cooldown' &&
        (node.startsOn === 'start' ? !running && result !== TreeStatus.Failure : result === TreeStatus.Success)) {
      this.timers[i] = host.now + node.durationMs;
    }
    if (node.kind === 'Once' && result === TreeStatus.Success) this.once[i] = scope;
    if (node.kind === 'Repeat' && result === TreeStatus.Success) {
      this.clear(node.child, host);
      this.cursors[i] = this.cursors[i]! + 1;
      if (this.cursors[i]! >= node.count) return TreeStatus.Success;
      this.timers[i] = host.now + node.intervalMs;
      return TreeStatus.Running;
    }
    return result;
  }
}

/** 候選表採用資料順序。專屬腳本先於血量切階與選招。 */
export interface DirectTreeSelector {
  readonly candidates: readonly Extract<BossTreeAction, { kind: 'Cast' }>[];
  readonly script?: Extract<BossTreeAction, { kind: 'Script' }>['script'];
}

/** 把固定形狀的選招樹編譯成候選表。其他樹形使用一般執行器。 */
export function compileDirectSelector(root: BossTreeNode): DirectTreeSelector | undefined {
  if (root.type !== 'Selector' || root.policy !== 'priority' ||
      (root.children.length !== 2 && root.children.length !== 3)) return undefined;
  const scriptNode = root.children.length === 3 ? root.children[0] : undefined;
  if (scriptNode && (scriptNode.type !== 'Action' || scriptNode.kind !== 'Script')) return undefined;
  const phase = root.children.at(-2);
  const normal = root.children.at(-1);
  if (phase?.type !== 'Action' || phase.kind !== 'AdvancePhase' ||
      normal?.type !== 'Sequence' || normal.children.length !== 2) return undefined;
  const [gate, choice] = normal.children;
  if (gate?.type !== 'Condition' || gate.kind !== 'CanSelectAttack' ||
      choice?.type !== 'Selector' || choice.policy !== 'uniformReady') return undefined;
  const candidates: Extract<BossTreeAction, { kind: 'Cast' }>[] = [];
  for (const leaf of choice.children) {
    if (leaf.type !== 'Action' || leaf.kind !== 'Cast' || leaf.join === 'finished') return undefined;
    candidates.push(leaf);
  }
  return { candidates, script: scriptNode?.script };
}
