import { describe, expect, it } from 'vitest';
import { DPS_UPDATE_INTERVAL_MS, shouldAutoPause, shouldUpdateDps } from './battle-page.rules';

describe('battle-page 純規則', () => {
  it('DPS：開啟時 500 ms 內只更新一次，關閉時不更新', () => {
    expect(shouldUpdateDps(true, 1000, 400)).toBe(true);
    expect(shouldUpdateDps(true, 1000, 600)).toBe(false);
    expect(shouldUpdateDps(false, 1000, 0)).toBe(false);
  });

  it('autoPause：偏好開啟且 running 無對話無結算才暫停', () => {
    expect(shouldAutoPause(true, 'running', false, false)).toBe(true);
    expect(shouldAutoPause(false, 'running', false, false)).toBe(false);
    expect(shouldAutoPause(true, 'running', true, false)).toBe(false);
    expect(shouldAutoPause(true, 'running', false, true)).toBe(false);
    expect(shouldAutoPause(true, 'paused', false, false)).toBe(false);
  });
});
