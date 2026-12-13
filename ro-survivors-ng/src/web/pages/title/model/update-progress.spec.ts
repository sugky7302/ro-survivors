import { describe, expect, it } from 'vitest';
import { serviceWorkerProgress } from './update-progress';

describe('標題的 Worker 進度', () => {
  it('辨識原作進度訊息並轉為整數百分比', () => {
    expect(serviceWorkerProgress({ t: 'sw-progress', p: 0.426 })).toBe(43);
    expect(serviceWorkerProgress({ t: 'sw-progress', p: 1.1 })).toBe(100);
    expect(serviceWorkerProgress({ t: 'sw-progress', p: NaN })).toBeNull();
    expect(serviceWorkerProgress({ t: 'other', p: 1 })).toBeNull();
  });
});
