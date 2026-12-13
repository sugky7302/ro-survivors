import { describe, expect, it } from 'vitest';
import { accumulateFixedSteps } from './fixed-timestep';

describe('accumulateFixedSteps', () => {
  it('小於步長的 delta 不產生步數，只累積', () => {
    expect(accumulateFixedSteps(0, 10, 16, 10)).toEqual({ accumulatorMs: 10, fixedSteps: 0 });
  });

  it('剛好等於步長時切出一步', () => {
    expect(accumulateFixedSteps(0, 16, 16, 10)).toEqual({ accumulatorMs: 0, fixedSteps: 1 });
  });

  it('累積多步並保留餘數', () => {
    expect(accumulateFixedSteps(0, 40, 16, 10)).toEqual({ accumulatorMs: 8, fixedSteps: 2 });
  });

  it('保留先前累積的餘數', () => {
    expect(accumulateFixedSteps(8, 8, 16, 10)).toEqual({ accumulatorMs: 0, fixedSteps: 1 });
  });

  it('超過 maxSteps 時捨棄多餘累積，避免死亡螺旋', () => {
    expect(accumulateFixedSteps(0, 1000, 16, 3)).toEqual({ accumulatorMs: 0, fixedSteps: 3 });
  });
});
