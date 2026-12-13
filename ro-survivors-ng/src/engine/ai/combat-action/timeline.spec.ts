import { expect, it } from 'vitest';
import { ActionTimeline, TimelineEvent } from './index';

const after = { nodeId: 'first', signal: TimelineEvent.OnExpire };

it('同時啟動的動作與同一事件的分支都維持資料順序', () => {
  const timeline = new ActionTimeline([
    { id: 'first' }, { id: 'a', after }, { id: 'second' }, { id: 'b', after },
  ], () => true);
  expect(timeline.initial.map((node) => node.id)).toEqual(['first', 'second']);
  expect(timeline.next('first', TimelineEvent.OnExpire).map((node) => node.id)).toEqual(['a', 'b']);
  expect(timeline.next('second', TimelineEvent.OnExpire)).toEqual([]);
  expect(timeline.next('first', TimelineEvent.OnHit)).toEqual([]);
});

it('拒絕重複、前向或循環參照及來源無法發出的通知', () => {
  expect(() => new ActionTimeline([{ id: 'first' }, { id: 'first' }], () => true)).toThrow(/重複/);
  expect(() => new ActionTimeline([{ id: 'a', after }, { id: 'first' }], () => true)).toThrow(/接續來源/);
  expect(() => new ActionTimeline([{ id: 'first', after }], () => true)).toThrow(/接續來源/);
  expect(() => new ActionTimeline([{ id: 'first' }, { id: 'a', after }], () => false)).toThrow(/接續來源/);
});

it('限制一次施放的節點數與最長接續鏈', () => {
  const steps = Array.from({ length: 129 }, (_, i) => ({ id: String(i) }));
  expect(() => new ActionTimeline(steps, () => true)).toThrow(/128/);
  const chain = steps.slice(0, 17).map((step, i) =>
    i === 0 ? step : { ...step, after: { ...after, nodeId: String(i - 1) } });
  expect(() => new ActionTimeline(chain, () => true)).toThrow(/深度/);
});
