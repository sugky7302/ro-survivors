import { describe, expect, it } from 'vitest';
import { pairUpgradedAffixes } from './upgrade-result';

describe('pairUpgradedAffixes', () => {
  it('順序改變時仍依屬性配對，並把多出的詞綴列為新增', () => {
    const rows = pairUpgradedAffixes(
      [{ stat: 'str', value: 3 }, { stat: 'agi', value: 12 }],
      [{ stat: 'vit', value: 5 }, { stat: 'agi', value: 12 }, { stat: 'str', value: 4 }],
    );
    expect(rows).toEqual([
      { before: { stat: 'str', value: 3 }, after: { stat: 'str', value: 4 }, raised: true },
      { before: { stat: 'agi', value: 12 }, after: { stat: 'agi', value: 12 }, raised: false },
      { after: { stat: 'vit', value: 5 }, raised: true },
    ]);
  });

  it('重複屬性與不同技能各自配對一次', () => {
    const rows = pairUpgradedAffixes(
      [{ stat: 'str', value: 1 }, { stat: 'skillLevel', skill: 'a', value: 1 }],
      [{ stat: 'skillLevel', skill: 'b', value: 1 }, { stat: 'str', value: 2 }, { stat: 'str', value: 5 }, { stat: 'skillLevel', skill: 'a', value: 1 }],
    );
    expect(rows.map(row => [row.before?.value, row.after.skill ?? row.after.value])).toEqual([[1, 2], [1, 'a'], [undefined, 'b'], [undefined, 5]]);
  });
});
