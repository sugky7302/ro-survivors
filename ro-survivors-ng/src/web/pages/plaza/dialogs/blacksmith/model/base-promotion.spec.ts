import { describe, expect, it } from 'vitest';
import { branchBonus, promotionRows, promotionTarget } from './base-promotion';

describe('基底升階比較', () => {
  it('升到 T2 時補足 FP 差額，並列出 +7 解鎖的加成', () => {
    const rows = promotionRows({ tier: 1, fp: 2 }, 'power');
    expect(rows.map(({ key, before, after }) => [key, before, after])).toEqual([
      ['refineCap', 7, 9], ['fp', 2, 6], ['affixSlots', 2, 4], ['cardSlots', 1, 1], ['bonus', 0, 2],
    ]);
  });

  it('升到 T3 時列出新增的嫁接次數與 +10 加成', () => {
    const rows = promotionRows({ tier: 2, fp: 0, branch: 'speed' }, 'speed');
    expect(rows.find(row => row.key === 'graftSlots')).toMatchObject({ before: 0, after: 1 });
    expect(rows.at(-1)).toEqual({ key: 'bonus', before: 0, after: 3, level: 10 });
  });

  it('三階沒有升階目標', () => {
    expect(promotionTarget({ tier: 3, fp: 0, branch: 'power' })).toBeUndefined();
    expect(promotionRows({ tier: 3, fp: 0, branch: 'power' }, 'power')).toEqual([]);
    expect(branchBonus(3, 'defense', 10)).toBe(6);
  });
});
