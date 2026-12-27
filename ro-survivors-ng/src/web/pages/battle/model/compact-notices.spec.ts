import { expect, it } from 'vitest';
import type { RunItemSlotHudView } from '@web/ui/battle-hud';
import { appendCompactNotices, compactNoticeChanges } from './compact-notices';

const item: RunItemSlotHudView = {
  slot: 'bag1', itemId: 'potion', nameKey: 'item.potion', icon: '', quality: 0, qualityCls: 'r0', level: 0, state: 'filled',
};
const initial = { slots: [item], levels: 1, finished: false };
const none = { items: [], levels: 0, quest: false };

it('延後顯示期間只保留最新升級提示，已用完時保留其他訊息', () => {
  const acquired = { text: '取得道具' };
  const first = { text: '升級 1', levelReminder: true };
  const next = { text: '升級 2', levelReminder: true };
  const queue = appendCompactNotices([acquired, first], [next], true);
  expect(queue).toEqual([acquired, next]);
  expect(appendCompactNotices(queue, [], true)).toEqual([acquired]);
});

it('續玩首筆資料、道具換格與消耗待選等級都不提示', () => {
  expect(compactNoticeChanges(undefined, initial)).toEqual(none);
  expect(compactNoticeChanges(initial, { ...initial, slots: [{ ...item, slot: 'bag2' }], levels: 0 })).toEqual(none);
});

it('同格道具品質提高也會通知', () => {
  const upgraded = { ...item, quality: 2 };
  expect(compactNoticeChanges(initial, { ...initial, slots: [upgraded] }).items).toEqual([upgraded]);
});

it('同次取樣保留道具入袋、疊加、劇情完成與待選等級增加，下一次不重複通知', () => {
  const slots = [{ ...item, level: 1 }, { ...item, slot: 'bag2' as const, itemId: 'dish' }];
  const next = { slots, levels: 3, finished: true };
  expect(compactNoticeChanges(initial, next)).toEqual({ items: slots, quest: true, levels: 3 });
  expect(compactNoticeChanges(next, next)).toEqual(none);
});
