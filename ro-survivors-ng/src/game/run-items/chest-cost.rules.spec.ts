import { expect, it } from 'vitest';
import { chestCost } from './chest-cost.rules';

it('依已開啟數量提高下一個寶箱的價格', () => {
  expect([0, 1, 2, 4, 9, 14, 19].map(chestCost)).toEqual([30, 57, 86, 154, 377, 674, 1047]);
});
