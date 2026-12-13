import { expect, it } from 'vitest';
import { runBattleSteps } from '@game/stages';

it('固定步在選單或掉落展示出現後立即停住', () => {
  let ticks = 0;
  runBattleSteps(3, () => ++ticks < 2);
  expect(ticks).toBe(2);
});
