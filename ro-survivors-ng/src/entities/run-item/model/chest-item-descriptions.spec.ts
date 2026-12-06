import { expect, it } from 'vitest';
import { chestItemsByGroup } from './chest-item-descriptions';

it('依原作欄位列出道具，並保留組合神器的區間', () => {
  expect(chestItemsByGroup('dish')).toHaveLength(6);
  const war = chestItemsByGroup('deity').find(({ id }) => id === 'g_war');
  expect(war?.min).toEqual(['+10% de daño', '+1% de crítico']);
  expect(war?.max).toEqual(['+20% de daño', '+3% de crítico']);
});
