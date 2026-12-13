import type { ActionEvent } from './events';

export { ActionEvent } from './events';
export { ActionTimeline, TimelineEvent } from './timeline';

/** 樹的葉節點由呼叫端提供。共用節點只管理登記順序及有限次重複。 */
export type ActionNode<Leaf> = Leaf
  | { readonly id: string; readonly type: 'Sequence' | 'Parallel'; readonly children: readonly ActionNode<Leaf>[] }
  | { readonly id: string; readonly type: 'Repeat'; readonly count: number | 'effectiveCount'; readonly child: ActionNode<Leaf> };

/** 在編譯後逐節點登記動作。並行子項按資料順序登記，各自的到期順序由排程器掌管。 */
export function runActionNode<Leaf extends { readonly type: string }, Context>(
  node: ActionNode<Leaf>, context: Context, count: number,
  visit: (node: Leaf, context: Context) => boolean,
): boolean {
  if ('children' in node) {
    let accepted = true;
    for (const child of node.children) {
      const success = runActionNode(child, context, count, visit);
      if (!success && node.type === 'Sequence') return false;
      accepted &&= success;
    }
    return accepted;
  }
  if ('child' in node) {
    const copies = node.count === 'effectiveCount' ? count : node.count;
    for (let index = 0; index < copies; index++) {
      if (!runActionNode(node.child, context, count, visit)) return false;
    }
    return true;
  }
  return visit(node as Leaf, context);
}

/** 登記上限與 ID 唯一性。使用者提供的內容須先通過結構驗證，再檢查資源。 */
export function validateActionTree<Leaf extends { readonly id: string }>(node: ActionNode<Leaf>): void {
  const ids = new Set<string>();
  /** 同一棵樹只登記一次節點 ID，保留修飾器的穩定掛點。 */
  function visit(current: ActionNode<Leaf>, depth: number): void {
    if (depth > 16 || ids.size >= 128 || ids.has(current.id)) {
      throw new Error(`動作樹超出節點限制或 ID 重複：${current.id}`);
    }
    ids.add(current.id);
    if ('children' in current) for (const child of current.children) visit(child, depth + 1);
    if ('child' in current) visit(current.child, depth + 1);
  }
  visit(node, 1);
}

/** 掛點可以侷限在原子本身，或訂閱整個程式已完成的通知。 */
export interface ActionHook<Leaf> {
  readonly signal: ActionEvent;
  readonly action: ActionNode<Leaf>;
}

/** 修改一個穩定掛點，或在程式末端附加結算事件。 */
export type ActionModifier<Leaf> =
  | { readonly op: 'patch'; readonly nodeId: string; readonly change: (leaf: Leaf) => Leaf }
  | { readonly op: 'wrap'; readonly nodeId: string; readonly hook: ActionHook<Leaf> }
  | { readonly op: 'append'; readonly hook: ActionHook<Leaf> };

/** 記錄有序程式與各事件對應的鉤子。結算物件本身不會被修飾器改動。 */
export interface ModifiedAction<Leaf> {
  readonly root: ActionNode<Leaf>;
  readonly hooks: Readonly<Partial<Record<ActionEvent, readonly {
    readonly nodeId?: string; readonly action: ActionNode<Leaf>;
  }[]>>>;
}

/** 依來源已定序的修飾器編譯一次，保留原節點 ID 及同掛點順序。 */
export function composeAction<Leaf extends { readonly id: string; readonly type: string }>(
  root: ActionNode<Leaf>, modifiers: readonly ActionModifier<Leaf>[],
): ModifiedAction<Leaf> {
  const patches = new Map<string, Array<(leaf: Leaf) => Leaf>>();
  const hooks: Partial<Record<ActionEvent, { nodeId?: string; action: ActionNode<Leaf> }[]>> = {};
  const anchored = new Set<string>();
  for (const modifier of modifiers) {
    if (modifier.op === 'patch') {
      const changes = patches.get(modifier.nodeId);
      if (changes) changes.push(modifier.change);
      else patches.set(modifier.nodeId, [modifier.change]);
    } else {
      validateActionTree(modifier.hook.action);
      const actions = hooks[modifier.hook.signal] ??= [];
      const nodeId = modifier.op === 'wrap' ? modifier.nodeId : undefined;
      actions.push({ action: modifier.hook.action, ...(nodeId && { nodeId }) });
      if (nodeId) anchored.add(nodeId);
    }
  }
  /** 只置換有數值修飾的葉。掛在非葉的包裝器會以其群組 ID 收到事件。 */
  function compile(node: ActionNode<Leaf>): ActionNode<Leaf> {
    anchored.delete(node.id);
    if ('children' in node) return { ...node, children: node.children.map(compile) };
    if ('child' in node) return { ...node, child: compile(node.child) };
    const changes = patches.get(node.id);
    if (!changes) return node;
    patches.delete(node.id);
    let updated = node as Leaf;
    for (const change of changes) updated = change(updated);
    if (updated.id !== node.id || updated.type !== node.type) throw new Error(`數值修飾器不可換掉節點：${node.id}`);
    return updated;
  }
  validateActionTree(root);
  const compiled = compile(root);
  if (anchored.size || patches.size) throw new Error(`找不到修飾器掛點：${[...anchored, ...patches.keys()].join('、')}`);
  return { root: compiled, hooks };
}

/** 推進一次已結算的通知。呼叫端提供已去重的事件及其來源節點。 */
export function dispatchActionHooks<Leaf extends { readonly type: string }, Context>(
  program: ModifiedAction<Leaf>, signal: ActionEvent, nodeId: string, context: Context,
  visit: (leaf: Leaf, context: Context) => boolean,
): void {
  const hooks = program.hooks[signal];
  if (!hooks) return;
  for (const hook of hooks) {
    if (hook.nodeId === undefined || hook.nodeId === nodeId) runActionNode(hook.action, context, 1, visit);
  }
}
