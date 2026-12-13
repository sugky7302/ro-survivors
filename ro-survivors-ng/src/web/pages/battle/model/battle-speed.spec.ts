import { expect, it } from 'vitest';
import { nextBattleSpeed } from './battle-shortcuts';

it('依序循環 1／2／3 倍速', () => {
  expect([nextBattleSpeed(1), nextBattleSpeed(2), nextBattleSpeed(3)]).toEqual([2, 3, 1]);
});
