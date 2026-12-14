import { expect, it } from 'vitest';
import { DropRevealQueue } from './drop-reveal-queue';

it('僅首批掉落暫停輸入，同物品可依不同事件編號確認，離場清空', () => {
  const queue = new DropRevealQueue();
  const item = { id: 1, nameKey: 'item.test', kind: 'card', quality: 2 } as const;
  expect(queue.enqueue([])).toBe(false);
  expect(queue.enqueue([item, { ...item, id: 2 }])).toBe(true);
  expect(queue.enqueue([{ ...item, id: 3 }])).toBe(false);
  queue.dismiss(2);
  expect(queue.view().queue?.map(entry => entry.id)).toEqual([1, 3]);
  queue.dismiss(1);
  queue.dismiss(3);
  expect(queue.active()).toBe(false);
  expect(queue.enqueue([item])).toBe(true);
  queue.clear();
  expect(queue.view()).toEqual({});
});
