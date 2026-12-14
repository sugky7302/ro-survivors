import { expect, it } from 'vitest';
import { chestCardCopy } from './chest-item-copy';

it('神器卡片顯示逐次取整後的累計防禦值', () => {
  const tooltip = chestCardCopy('g_bulwark', undefined, [10, 10, 10], key => key);
  expect(tooltip?.effectRows[0].amount).toBe('+3');
});
