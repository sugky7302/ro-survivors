import { describe, expect, it } from 'vitest';
import { ActionEvent, composeAction, dispatchActionHooks, runActionNode, type ActionNode } from './index';

/** 供測試使用的簡單可記錄原子。 */
interface Sample {
  readonly id: string;
  readonly type: 'Sample';
  readonly value: number;
}

/** 回傳會記錄在測試輸出中的葉。 */
function sample(id: string, value: number): Sample {
  return { id, value, type: 'Sample' };
}

/** 記錄已登記的葉，模擬前置條件不通過。 */
function record(node: Sample, events: number[]): boolean {
  events.push(node.value);
  return node.value >= 0;
}

describe('共用原子及修飾器', () => {
  it('掛點常數保留原始事件字串，既有資料仍可傳入同名型別', () => {
    const events: ActionEvent[] = ['OnHit', 'OnKill', 'OnExpire'];
    expect(Object.values(ActionEvent)).toEqual(events);
  });

  it('序列遇到失敗後停止，並行登記所有子項，重複有明確的次數', () => {
    const events: number[] = [];
    const parallel: ActionNode<Sample> = { id: 'root', type: 'Parallel', children: [
      { id: 'sequence', type: 'Sequence', children: [sample('a', -1), sample('b', 2)] },
      { id: 'repeat', type: 'Repeat', count: 'effectiveCount', child: sample('c', 3) },
    ] };
    expect(runActionNode(parallel, events, 2, record)).toBe(false);
    expect(events).toEqual([-1, 3, 3]);
  });

  it('包裝只訂閱指定原子，附加訂閱整個程式，數值改動沿用登記順序', () => {
    const node = sample('emit', 2);
    const events: number[] = [];
    const compiled = composeAction(node, [
      { op: 'patch', nodeId: 'emit', change: (leaf) => ({ ...leaf, value: leaf.value + 1 }) },
      { op: 'patch', nodeId: 'emit', change: (leaf) => ({ ...leaf, value: leaf.value * 2 }) },
      { op: 'wrap', nodeId: 'emit', hook: { signal: ActionEvent.OnHit, action: sample('split', 10) } },
      { op: 'append', hook: { signal: ActionEvent.OnHit, action: sample('bonus', 20) } },
      { op: 'append', hook: { signal: ActionEvent.OnKill, action: sample('kill', 30) } },
      { op: 'append', hook: { signal: ActionEvent.OnExpire, action: sample('expire', 40) } },
    ]);
    runActionNode(compiled.root, events, 1, record);
    dispatchActionHooks(compiled, ActionEvent.OnHit, 'emit', events, record);
    dispatchActionHooks(compiled, ActionEvent.OnHit, 'unrelated', events, record);
    dispatchActionHooks(compiled, ActionEvent.OnKill, 'unrelated', events, record);
    dispatchActionHooks(compiled, ActionEvent.OnExpire, 'emit', events, record);
    expect(events).toEqual([6, 10, 20, 20, 30, 40]);
    expect(node.value).toBe(2);
  });

  it('拒絕不存在的掛點和試圖改寫 ID 的修飾器', () => {
    const node = sample('emit', 2);
    expect(() => composeAction(node, [
      { op: 'wrap', nodeId: 'missing', hook: { signal: ActionEvent.OnHit, action: sample('split', 3) } },
    ])).toThrow('missing');
    expect(() => composeAction(node, [
      { op: 'patch', nodeId: 'emit', change: (leaf) => ({ ...leaf, id: 'changed' }) },
    ])).toThrow('emit');
  });
});
