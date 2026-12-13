import { expect, it } from 'vitest';

import type { BossTreeNode } from '../monsters/boss-trees.schema';
import { BossTree, BossTreeState, TreeStatus, bossWaitMs, holdsBossMovement, type BossTreeHost } from './behavior-tree';

const first = { id: 'first', type: 'Action', kind: 'Script', script: 'geffen' } as const;
const second = { ...first, id: 'second' } as const;
const wait = { id: 'wait', type: 'Action', kind: 'Wait', durationMs: 30, holdMovement: true } as const;

/** 把工作推進、取消及純條件顯式交給測試步。 */
function world() {
  const calls: string[] = [];
  const pending = new Set<number>();
  let nextHandle = 1;
  const host: BossTreeHost & { now: number; phase: number; valid: boolean } = {
    now: 0,
    phase: 0,
    valid: true,
    random: () => { calls.push('draw'); return 0.25; },
    condition: () => host.valid,
    canStart: () => true,
    start: ({ id }) => {
      calls.push(id);
      if (id === 'fail') return -1;
      const handle = nextHandle++;
      pending.add(handle);
      return handle;
    },
    pending: (handle) => pending.has(handle),
    cancel: (handle) => { calls.push(`cancel ${handle}`); pending.delete(handle); },
    waitMs: bossWaitMs,
    onRunning: (node) => { if (holdsBossMovement(node)) calls.push('hold'); },
  };
  return { calls, pending, host };
}

it('序列等待第一段完成，再於同一步登記下一段', () => {
  const tree = new BossTree({ id: 'root', type: 'Sequence', children: [first, second] });
  const { host, calls, pending } = world();
  const one = new BossTreeState(tree);
  expect(one.tick(host)).toBe(TreeStatus.Running);
  expect(calls).toEqual(['first']);
  const state = new BossTreeState(tree, JSON.parse(JSON.stringify(one.capture())));
  expect(state.tick(host)).toBe(TreeStatus.Running);
  expect(calls).toEqual(['first']);
  pending.delete(1);
  expect(state.tick(host)).toBe(TreeStatus.Running);
  expect(calls).toEqual(['first', 'second']);
  pending.delete(2);
  expect(state.tick(host)).toBe(TreeStatus.Success);
});

it('平行失敗會依工作所有者撤銷仍在等待的分支', () => {
  const fail = { ...first, id: 'fail' };
  const tree = new BossTree({ id: 'root', type: 'Parallel', children: [first, fail, second] });
  const { host, calls, pending } = world();
  expect(new BossTreeState(tree).tick(host)).toBe(TreeStatus.Failure);
  expect(calls).toEqual(['first', 'fail', 'cancel 1']);
  expect(pending.size).toBe(0);
});

it('優先分支重查條件，取消舊工作後才啟動搶占工作', () => {
  const tree = new BossTree({ id: 'root', type: 'Selector', policy: 'priority', children: [
    { id: 'higher', type: 'Sequence', children: [
      { id: 'guard', type: 'Condition', kind: 'CanSelectAttack' }, first,
    ] }, second,
  ] });
  const { host, calls } = world();
  const state = new BossTreeState(tree);
  host.valid = false;
  expect(state.tick(host)).toBe(TreeStatus.Running);
  host.valid = true;
  expect(state.tick(host)).toBe(TreeStatus.Running);
  expect(calls).toEqual(['second', 'cancel 1', 'first']);
});

it('超時取消跨步動作。Chance 在同一次啟動只消耗一次亂數', () => {
  const tree = new BossTree({ id: 'limit', type: 'Decorator', kind: 'TimeLimit', durationMs: 10,
    child: { id: 'chance', type: 'Decorator', kind: 'Chance', probability: 0.5, child: first } });
  const state = new BossTreeState(tree);
  const { host, calls } = world();
  expect(state.tick(host)).toBe(TreeStatus.Running);
  host.now = 9;
  expect(state.tick(host)).toBe(TreeStatus.Running);
  host.now = 10;
  expect(state.tick(host)).toBe(TreeStatus.Failure);
  expect(calls).toEqual(['draw', 'first', 'cancel 1']);
});

it('等候與重複跨步延續，階段一次性標記保留至下一階段', () => {
  const root = { id: 'only', type: 'Decorator', kind: 'Once', scope: 'phase',
    child: { id: 'repeat', type: 'Decorator', kind: 'Repeat', count: 2, intervalMs: 5, child: wait } } satisfies BossTreeNode;
  const state = new BossTreeState(new BossTree(root));
  const { host, calls } = world();
  for (const now of [0, 29, 30, 34, 35, 64]) {
    host.now = now;
    expect(state.tick(host)).toBe(TreeStatus.Running);
  }
  host.now = 65;
  expect(state.tick(host)).toBe(TreeStatus.Success);
  expect(state.tick(host)).toBe(TreeStatus.Failure);
  host.phase = 1;
  expect(state.tick(host)).toBe(TreeStatus.Running);
  expect(calls).toEqual(['hold', 'hold', 'hold', 'hold', 'hold']);
});

it('反轉終態並保留冷卻，冷卻到期的步即可再次啟動', () => {
  const root = { id: 'invert', type: 'Decorator', kind: 'Inverter',
    child: { id: 'cooldown', type: 'Decorator', kind: 'Cooldown', durationMs: 15, startsOn: 'success',
      child: { ...wait, durationMs: 0 } } } satisfies BossTreeNode;
  const state = new BossTreeState(new BossTree(root));
  const { host } = world();
  expect(state.tick(host)).toBe(TreeStatus.Failure);
  host.now = 14;
  expect(state.tick(host)).toBe(TreeStatus.Success);
  host.now = 15;
  expect(state.tick(host)).toBe(TreeStatus.Failure);
});

it('讀取抽離前留在等待節點的快照，沿用原截止時間且不重播第一段', () => {
  const tree = new BossTree({ id: 'root', type: 'Sequence', children: [first, wait, second] });
  // 固定舊執行器在 80 ms 登記等待 30 ms 後的輸出，避免讀寫兩端同時改動而掩蓋不相容。
  const state = new BossTreeState(tree, {
    states: [3, 1, 3, 0], cursors: [1, 0, 0, 0], timers: [-1, -1, 110, -1],
    handles: [0, 0, 0, 0], once: [-1, -1, -1, -1],
  });
  const { calls, host } = world();
  host.now = 109;
  expect(state.tick(host)).toBe(TreeStatus.Running);
  expect(calls).toEqual(['hold']);
  host.now = 110;
  expect(state.tick(host)).toBe(TreeStatus.Running);
  expect(calls).toEqual(['hold', 'second']);
});

it('只有主動移動與指定停步的等待節點會暫停一般移動', () => {
  expect(holdsBossMovement({ id: 'move', type: 'Action', kind: 'Move', distance: 100, durationMs: 10 })).toBe(true);
  expect(holdsBossMovement({ ...wait, holdMovement: false })).toBe(false);
  expect(holdsBossMovement(first)).toBe(false);
});
