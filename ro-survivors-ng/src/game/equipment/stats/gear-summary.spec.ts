import { expect, it } from 'vitest';
import { computeRefinedBaseStats } from '../refine.rules';
import { gearSummary } from './gear-summary';

it('提示使用精煉後的正值攻防，保留實戰使用的防禦精度', () => {
  const weapon = { itemId: 1104, quality: 3, refine: 2 };
  const armor = { itemId: 2357, quality: 2, refine: 3 };
  const raw = computeRefinedBaseStats(armor);
  expect(gearSummary(weapon)).toEqual({ atk: 40, matk: undefined, def: undefined });
  expect(gearSummary(armor)).toEqual({ atk: undefined, matk: undefined, def: Math.round(raw.def) });
  expect(computeRefinedBaseStats(armor)).toEqual(raw);
});
