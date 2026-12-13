import { describe, expect, it } from 'vitest';
import { createEndlessRuntime, toEndlessSummary, toPublicEndlessState } from './endless-tower';

describe('endless.floors（樓層模式欄位）', () => {
  it('樓層模式第 1 層：floors={next:1}，公開狀態與結算都帶 floorsNext', () => {
    const endless = createEndlessRuntime(1, 10, undefined, 0, true);
    expect(endless.floors).toEqual({ next: 1 });
    expect(toPublicEndlessState(endless).floorsNext).toBe(1);
    expect(toEndlessSummary(endless).floorsNext).toBe(1);
  });

  it('一般無盡（波次）模式：floors=null，floorsNext=null', () => {
    const endless = createEndlessRuntime(1, 10, undefined, 0, false);
    expect(endless.floors).toBeNull();
    expect(toPublicEndlessState(endless).floorsNext).toBeNull();
    expect(toEndlessSummary(endless).floorsNext).toBeNull();
  });
});
