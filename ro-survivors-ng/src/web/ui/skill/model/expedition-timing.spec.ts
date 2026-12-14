import { expect, it } from 'vitest';
import { timingRows } from './skill-tooltip';

it('只有普攻顯示攻速溢出，變動詠唱、固定動作與冷卻分列', () => {
  const stats = { agi: 400, int: 20, dex: 90, castHaste: 0 };
  const attack = timingRows('atk_rod', true, stats);
  expect(attack.map(row => row.value)).toEqual(['0.14 s · 7.14/s', '193.00 / 193', '+108%']);
  const bolt = timingRows('firebolt', false, stats);
  expect(bolt.map(row => row.value)).toEqual(['1 s · 1.00/s', '0 s', '1 s', '0 s']);
  expect(timingRows('meteor_storm', false, stats).slice(1).map(row => row.value)).toEqual(['0.4 s', '0.3 s', '6 s']);
});
