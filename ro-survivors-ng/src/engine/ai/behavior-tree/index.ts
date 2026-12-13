const MAX_CHILDREN = 16;

export const TreeStatus = { Ready: 0, Success: 1, Failure: 2, Running: 3 } as const;
/** 一次節點推進的結果。Ready 僅供執行器內部標記。 */
export type TreeStatus = (typeof TreeStatus)[keyof typeof TreeStatus];

/** 條件葉節點只查詢狀態。實際判斷欄位由使用端定義。 */
interface ConditionLeaf {
  readonly id: string;
  readonly type: 'Condition';
}

/** 動作預設等待工作結束。指定 scheduled 時，登記成功即可進入下一個節點。 */
interface ActionLeaf {
  readonly id: string;
  readonly type: 'Action';
  readonly join?: 'scheduled' | 'finished';
}

/** 依優先序搶占，或從已就緒的子節點等機率抽選。 */
interface BehaviorSelector<C, A> {
  id: string;
  type: 'Selector';
  policy: 'priority' | 'uniformReady';
  children: BehaviorNode<C, A>[];
}

/** 裝飾節點的狀態保存規則。 */
export type BehaviorDecorator<C, A> =
  | { id: string; type: 'Decorator'; kind: 'Cooldown'; durationMs: number; startsOn: 'start' | 'success'; child: BehaviorNode<C, A> }
  | { id: string; type: 'Decorator'; kind: 'Repeat'; count: number; intervalMs: number; child: BehaviorNode<C, A> }
  | { id: string; type: 'Decorator'; kind: 'Chance'; probability: number; child: BehaviorNode<C, A> }
  | { id: string; type: 'Decorator'; kind: 'Inverter'; child: BehaviorNode<C, A> }
  | { id: string; type: 'Decorator'; kind: 'TimeLimit'; durationMs: number; child: BehaviorNode<C, A> }
  | { id: string; type: 'Decorator'; kind: 'Once'; scope: 'spawn' | 'phase'; child: BehaviorNode<C, A> };
/** 有固定子節點順序的行為樹節點。 */
export type BehaviorNode<C, A> = C | A | BehaviorDecorator<C, A>
  | BehaviorSelector<C, A>
  | { id: string; type: 'Sequence' | 'Parallel'; children: BehaviorNode<C, A>[] };

/** 將領域規則與工作生命週期接到模擬時鐘。資格查詢不得改變狀態或消耗亂數。 */
export interface BehaviorHost<C, A> {
  readonly now: number;
  readonly phase: number;
  /** 僅在確定要抽選時取得介於零與一之間、不含一的亂數。 */
  random(): number;
  /** 同一節點每步只查詢一次，搶占與實際執行共用結果。 */
  condition(node: C): boolean;
  /** 判斷非計時動作能否在本步啟動。 */
  canStart(node: A): boolean;
  /** 負值表示拒絕，零表示立即完成，正值表示可追蹤的工作。 */
  start(node: A): number;
  /** 回報工作是否仍在執行，供跨步等待與續玩查詢。 */
  pending(handle: number): boolean;
  /** 動作遭搶占、逾時或中斷時，取消仍在執行的工作。 */
  cancel(handle: number): void;
  /** 純計時動作回傳等待毫秒數，其餘回傳 undefined。查詢不得產生副作用。 */
  waitMs?(node: A): number | undefined;
  /** 動作仍在等待時通知宿主，本步可據此暫停其他行為。 */
  onRunning?(node: A): void;
}

/** 與版號固定的節點表一起保存。負數代表未使用的計時器。 */
export interface TreeSnapshot {
  readonly states: number[];
  readonly cursors: number[];
  readonly timers: number[];
  readonly handles: number[];
  readonly once: number[];
}

/**
 * 按資料順序建立共用索引。建立後不得變更節點或子節點順序。
 * 同一棵樹不得重用節點物件。每層最多 16 個直接子節點，重複次數上限為 255。
 */
export class BehaviorTree<C extends ConditionLeaf, A extends ActionLeaf> {
  readonly ids = new Map<BehaviorNode<C, A>, number>();
  readonly root: BehaviorNode<C, A>;

  /** 若子節點共用物件或超過執行緩衝區容量，立即拒絕整棵樹。 */
  constructor(root: BehaviorNode<C, A>) {
    this.root = root;
    this.index(root);
  }

  /** 依樹的資料順序索引。 */
  private index(node: BehaviorNode<C, A>): void {
    if (this.ids.has(node)) throw new Error('每個行為樹節點必須有獨立的執行位置。');
    this.ids.set(node, this.ids.size);
    if (node.type === 'Decorator') {
      if (node.kind === 'Repeat' && node.count > 255) throw new Error('重複次數超過游標上限。');
      this.index(node.child);
    } else if (node.type !== 'Condition' && node.type !== 'Action') {
      if (node.children.length > MAX_CHILDREN) throw new Error('行為樹分支超過 16 個子節點。');
      for (const child of node.children) this.index(child);
    }
  }
}

/** 每個執行個體獨立持有的游標。每步重用候選緩衝區和狀態。 */
export class BehaviorTreeState<C extends ConditionLeaf, A extends ActionLeaf> {
  private readonly states: Uint8Array;
  private readonly cursors: Uint8Array;
  private readonly timers: Float64Array;
  private readonly handles: Float64Array;
  private readonly once: Float64Array;
  private readonly candidates = new Uint8Array(MAX_CHILDREN);
  private readonly seenAt: Float64Array;
  private readonly conditionResult: Uint8Array;
  private tickId = 0;

  /** 以相同版本的節點索引建立或還原狀態。 */
  constructor(private readonly tree: BehaviorTree<C, A>, saved?: TreeSnapshot) {
    const size = tree.ids.size;
    if (saved && [saved.states, saved.cursors, saved.timers, saved.handles, saved.once].some((v) => v.length !== size)) {
      throw new Error('行為樹快照的節點數不同。');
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
  tick(host: BehaviorHost<C, A>): TreeStatus {
    this.tickId++;
    const result = this.step(this.tree.root, host);
    if (result !== TreeStatus.Running) this.clear(this.tree.root, host);
    return result;
  }

  /** 複製節點狀態。還原前，宿主需自行接回快照所參照的工作。 */
  capture(): TreeSnapshot {
    return { states: [...this.states], cursors: [...this.cursors], timers: [...this.timers],
      handles: [...this.handles], once: [...this.once] };
  }

  /** 停止已登記的持續動作並重置本輪執行。 */
  cancel(host: BehaviorHost<C, A>): void {
    this.clear(this.tree.root, host);
  }

  /** 清理暫態。只中止仍執行中的動作。 */
  private clear(node: BehaviorNode<C, A>, host: BehaviorHost<C, A>): void {
    const index = this.tree.ids.get(node)!;
    if (this.states[index] === TreeStatus.Ready) return;
    if (node.type === 'Action' && this.states[index] === TreeStatus.Running && this.handles[index]! > 0) {
      host.cancel(this.handles[index]!);
    }
    this.states[index] = TreeStatus.Ready;
    this.cursors[index] = 0;
    this.handles[index] = 0;
    if (node.type !== 'Decorator' || node.kind !== 'Cooldown') this.timers[index] = -1;
    if (node.type === 'Decorator') this.clear(node.child, host);
    else if (node.type !== 'Condition' && node.type !== 'Action') {
      for (const child of node.children) this.clear(child, host);
    }
  }

  /** 快速判定分支能否搶占。只有純條件及葉的啟動資格會預先執行。 */
  private eligible(node: BehaviorNode<C, A>, host: BehaviorHost<C, A>): boolean {
    if (node.type === 'Condition') return this.condition(node, host);
    if (node.type === 'Action') return host.waitMs?.(node) !== undefined || host.canStart(node);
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
  private condition(node: C, host: BehaviorHost<C, A>): boolean {
    const i = this.tree.ids.get(node)!;
    if (this.seenAt[i] !== this.tickId) {
      this.seenAt[i] = this.tickId;
      this.conditionResult[i] = Number(host.condition(node));
    }
    return this.conditionResult[i] === 1;
  }

  /** 保存結果以便序列、平行與裝飾節點跨步繼續。 */
  private step(node: BehaviorNode<C, A>, host: BehaviorHost<C, A>): TreeStatus {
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
  private select(node: BehaviorSelector<C, A>, i: number, host: BehaviorHost<C, A>): TreeStatus {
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

  /** 純計時動作使用模擬時鐘。其他動作依登記結果決定是否等待。 */
  private action(node: A, i: number, host: BehaviorHost<C, A>): TreeStatus {
    const running = this.states[i] === TreeStatus.Running;
    const waitMs = host.waitMs?.(node);
    if (waitMs !== undefined) {
      if (!running) this.timers[i] = host.now + waitMs;
      if (host.now >= this.timers[i]!) return TreeStatus.Success;
      host.onRunning?.(node);
      return TreeStatus.Running;
    }
    if (!running && !host.canStart(node)) return TreeStatus.Failure;
    const handle = running ? this.handles[i]! : host.start(node);
    if (handle < 0) return TreeStatus.Failure;
    this.handles[i] = handle;
    const waits = !('join' in node) || node.join === 'finished';
    if (waits && handle > 0 && host.pending(handle)) {
      host.onRunning?.(node);
      return TreeStatus.Running;
    }
    return TreeStatus.Success;
  }

  /** 推進一個裝飾節點。間隔為零的重複最多每步完成一次。 */
  private decorate(
    node: BehaviorDecorator<C, A>, i: number, host: BehaviorHost<C, A>,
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
