import { expect, it } from 'vitest';

import { BehaviorTree, BehaviorTreeState, TreeStatus, type BehaviorHost } from './index';

/** 用通行權作為條件，確認引擎只讀取宿主的判斷結果。 */
interface Gate {
  id: string;
  type: 'Condition';
  open: boolean;
}

/** 用計時與可取消的搬運工作測試跨步執行。 */
interface Delivery {
  id: string;
  type: 'Action';
  delay?: number;
  join?: 'scheduled' | 'finished';
}

/** 每份測試宿主各自持有時鐘與工作，只有樹的定義可以共用。 */
function createHost() {
  const calls: string[] = [];
  const pending = new Set<number>();
  const host: BehaviorHost<Gate, Delivery> & { now: number } = {
    now: 0, phase: 0,
    condition: (gate) => gate.open,
    random: () => 0.75,
    waitMs: (node) => node.delay,
    canStart: () => true,
    start: (node) => {
      const handle = calls.push(node.id);
      pending.add(handle);
      return handle;
    },
    pending: (handle) => pending.has(handle),
    cancel: (handle) => { pending.delete(handle); },
  };
  return { calls, pending, host };
}

it('同一個定義可同時推進兩份狀態，取消其中一份不會中斷另一份', () => {
  const tree = new BehaviorTree<Gate, Delivery>({
    id: 'route', type: 'Sequence', children: [
      { id: 'gate', type: 'Condition', open: true },
      { id: 'pause', type: 'Action', delay: 10 },
      { id: 'deliver', type: 'Action' },
    ],
  });
  const first = createHost();
  const second = createHost();
  const a = new BehaviorTreeState(tree);
  const b = new BehaviorTreeState(tree);
  expect(a.tick(first.host)).toBe(TreeStatus.Running);
  first.host.now = second.host.now = 10;
  expect(a.tick(first.host)).toBe(TreeStatus.Running);
  expect(b.tick(second.host)).toBe(TreeStatus.Running);
  expect(first.calls).toEqual(['deliver']);
  expect(second.calls).toEqual([]);
  second.host.now = 20;
  expect(b.tick(second.host)).toBe(TreeStatus.Running);
  a.cancel(first.host);
  expect(first.pending.size).toBe(0);
  expect(second.pending.has(1)).toBe(true);
  second.pending.clear();
  expect(b.tick(second.host)).toBe(TreeStatus.Success);
});

it('登記即放行的動作不阻擋下一個動作，還原後只等待尚未完成的工作', () => {
  const tree = new BehaviorTree<Gate, Delivery>({
    id: 'route', type: 'Sequence', children: [
      { id: 'signal', type: 'Action', join: 'scheduled' },
      { id: 'deliver', type: 'Action', join: 'finished' },
    ],
  });
  const { calls, host, pending } = createHost();
  const state = new BehaviorTreeState(tree);
  expect(state.tick(host)).toBe(TreeStatus.Running);
  expect(calls).toEqual(['signal', 'deliver']);
  const restored = new BehaviorTreeState(tree, state.capture());
  expect(restored.tick(host)).toBe(TreeStatus.Running);
  pending.delete(2);
  expect(restored.tick(host)).toBe(TreeStatus.Success);
  expect(calls).toEqual(['signal', 'deliver']);
  expect(pending.has(1)).toBe(true);
});

it('載入時拒絕共用執行位置或超出固定緩衝區的節點', () => {
  const leaf: Delivery = { id: 'deliver', type: 'Action' };
  expect(() => new BehaviorTree<Gate, Delivery>({
    id: 'both', type: 'Parallel', children: [leaf, leaf],
  })).toThrow(/獨立的執行位置/);
  expect(() => new BehaviorTree<Gate, Delivery>({
    id: 'choose', type: 'Selector', policy: 'uniformReady',
    children: Array.from({ length: 17 }, (_, i) => ({ ...leaf, id: String(i) })),
  })).toThrow(/16 個子節點/);
  expect(() => new BehaviorTree<Gate, Delivery>({
    id: 'repeat', type: 'Decorator', kind: 'Repeat', count: 256, intervalMs: 1, child: leaf,
  })).toThrow(/游標上限/);
});
