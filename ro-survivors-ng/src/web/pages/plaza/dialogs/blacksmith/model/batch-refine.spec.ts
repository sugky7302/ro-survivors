import { describe, expect, it } from 'vitest';
import { addRefineStep, defaultRefineTarget, EMPTY_BATCH_REPORT, refineTargets } from './batch-refine';

describe('連續精煉規則', () => {
  it('低於安全值時預設 +4，之後要求玩家選擇', () => {
    expect(defaultRefineTarget(0, 15)).toBe(4);
    expect(defaultRefineTarget(3, 15)).toBe(4);
    expect(defaultRefineTarget(4, 15)).toBeNull();
    expect(defaultRefineTarget(0, 3)).toBe(3);
  });

  it('目標只列出目前等級之上到上限', () => {
    expect(refineTargets(2, 5)).toEqual([3, 4, 5]);
    expect(refineTargets(5, 5)).toEqual([]);
  });

  it('逐次累計結果、點數與各種礦石', () => {
    const first = addRefineStep(EMPTY_BATCH_REPORT, { success: true, previousRefine: 4, newRefine: 5 },
      { kafra: 10, ore: 1011, oreCount: 1 });
    const second = addRefineStep(first, { success: false, previousRefine: 5, newRefine: 5 },
      { kafra: 10, ore: 1011, oreCount: 2 });
    expect(second.kafra).toBe(20);
    expect(second.ores).toEqual({ 1011: 3 });
    expect(second.entries).toEqual([
      { attempt: 1, from: 4, to: 5, success: true },
      { attempt: 2, from: 5, to: 5, success: false },
    ]);
  });
});
