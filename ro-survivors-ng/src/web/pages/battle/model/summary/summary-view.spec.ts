import { describe, expect, it } from 'vitest';
import { toBossView } from './summary-view';

describe('toBossView', () => {
  const base = { defId: 'x', nameKey: 'monster.x.name', isMvp: true, hp: 83, maxHp: 1000, remainingRatio: 0.083, engagedMs: 90_000 };

  it('輸出不足時給出差距比例', () => {
    const view = toBossView({ ...base, effectiveDps: 503, requiredDps: 549 }, (k) => k);
    expect(view.dpsGapRatio).toBeCloseTo(549 / 503 - 1);
    expect(view.name).toBe('monster.x.name');
  });

  it('輸出已足夠或沒有時限時不給差距', () => {
    expect(toBossView({ ...base, effectiveDps: 600, requiredDps: 549 }, (k) => k).dpsGapRatio).toBeUndefined();
    expect(toBossView({ ...base, effectiveDps: 0, requiredDps: 549 }, (k) => k).dpsGapRatio).toBeUndefined();
    expect(toBossView({ ...base, effectiveDps: 500 }, (k) => k).requiredDps).toBeUndefined();
  });
});
