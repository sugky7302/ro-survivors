import { expect, it } from 'vitest';

import { damageNumberColor } from './critical-number-style';

it('damageNumberColor：爆擊金、毒紫、玩家受擊紅、一般白', () => {
  expect(damageNumberColor({ type: 'heal', x: 0, y: 0, amount: 1 })).toBe('#00ff00');
  expect(
    damageNumberColor({ type: 'damage', x: 0, y: 0, amount: 1, crit: true, isPlayerTarget: false, skillId: 'a' }),
  ).toBe('#ffd24a');
  expect(
    damageNumberColor({ type: 'damage', x: 0, y: 0, amount: 1, crit: false, isPlayerTarget: true, skillId: 'a' }),
  ).toBe('#ff0000');
  expect(damageNumberColor({
    type: 'damage', x: 0, y: 0, amount: 1, crit: false, isPlayerTarget: true, skillId: 'a', status: 'poison',
  })).toBe('#ff0000');
});
