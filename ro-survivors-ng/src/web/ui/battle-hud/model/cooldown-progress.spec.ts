import { describe, expect, it } from 'vitest';
import { cooldownProgress, isCooldownReady } from './cooldown-progress';

describe('cooldownProgress', () => {
  it('剩餘冷卻比例由 1 遞減到 0', () => {
    expect(cooldownProgress({ cooldownMs: 3000, maxCooldownMs: 3000 })).toBe(1);
    expect(cooldownProgress({ cooldownMs: 1500, maxCooldownMs: 3000 })).toBe(0.5);
    expect(cooldownProgress({ cooldownMs: 0, maxCooldownMs: 3000 })).toBe(0);
  });

  it('基本攻擊在 150ms 重試期內視為就緒', () => {
    expect(isCooldownReady({ cooldownMs: 150, isBasic: true })).toBe(true);
    expect(cooldownProgress({ cooldownMs: 150, maxCooldownMs: 600, isBasic: true })).toBe(0);
    expect(isCooldownReady({ cooldownMs: 150 })).toBe(false);
  });
});

it('實際冷卻最後 150 毫秒仍有遮罩，重試期和高速技能不畫遮罩', () => {
  const attack = { cooldownMs: 125, maxCooldownMs: 250, isBasic: true, retrying: false };
  expect(cooldownProgress(attack)).toBe(0.5);
  expect(cooldownProgress({ ...attack, maxCooldownMs: 249 })).toBe(0);
  expect(cooldownProgress({ ...attack, isBasic: false, retrying: true })).toBe(0);
});
