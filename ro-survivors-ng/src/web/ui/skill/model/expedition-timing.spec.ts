import { expect, it } from 'vitest';
import { timingRows } from './skill-tooltip';

it('只有普攻顯示攻速溢出，施放間隔只列一行', () => {
  const stats = { agi: 400, int: 20, dex: 90, castHaste: 0 };
  const attack = timingRows('atk_rod', true, stats);
  expect(attack.map(row => row.value)).toEqual(['0.14 s · 7.14/s', '193.00 / 193', '+108%']);
  const bolt = timingRows('firebolt', false, stats);
  expect(bolt.map(row => row.value)).toEqual(['2 s · 0.50/s']);
  expect(timingRows('meteor_storm', false, stats).map(row => row.value)).toHaveLength(1);
});
