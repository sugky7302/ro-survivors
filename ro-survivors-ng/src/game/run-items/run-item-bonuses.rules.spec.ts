import { expect, it } from 'vitest';
import { runItemStatBonus } from './run-item-bonuses.rules';

it('吸血祝福按每瓶比例累加，其他百分比道具仍逐瓶取整', () => {
  const effect = { key: 'lifesteal', ratio: 1 };
  expect(runItemStatBonus([.001], effect)).toBe(.001);
  expect(runItemStatBonus([.001, .0015, .005], effect)).toBe(.0075);
  expect(runItemStatBonus([.015, .015], { key: 'doubleCast', ratio: 1 })).toBe(.04);
});
