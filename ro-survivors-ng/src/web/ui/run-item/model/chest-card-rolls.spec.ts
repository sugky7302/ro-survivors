import { expect, it } from 'vitest';
import { chestCardCopy } from './chest-item-copy';

it('舊神器不提供道具提示', () => {
  const tooltip = chestCardCopy('g_bulwark', undefined, [10, 10, 10], key => key);
  expect(tooltip).toBeUndefined();
});
