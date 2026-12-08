import { expect, it } from 'vitest';
import { chestItemsByGroup } from './chest-item-descriptions';

it('依原作欄位列出道具，並保留組合神器的區間', () => {
  expect(chestItemsByGroup('dish')).toHaveLength(6);
  const war = chestItemsByGroup('deity').find(({ id }) => id === 'g_war');
  expect(war?.effects).toEqual([
    { kind: 'damage', min: 10, max: 20, scale: 1, unit: 'percent' },
    { kind: 'crit', min: 1, max: 3, scale: 0.1, unit: 'percent' },
  ]);
});
