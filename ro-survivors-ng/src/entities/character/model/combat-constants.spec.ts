import { describe, expect, it } from 'vitest';
import {
  AGI_HASTE_PER_POINT,
  BASE_LEVEL_UP_HEAL_PCT,
  RUN_LEVEL_CARD_CHOICES,
  RUN_LEVEL_DAMAGE_PER_LEVEL,
  RUN_LEVEL_HP_PER_LEVEL,
} from './combat-constants';

describe('entities/character 共用戰鬥常數', () => {
  it('數值與原作一致', () => {
    expect(AGI_HASTE_PER_POINT).toBeCloseTo((1 / 0.6 - 1) / 99, 6);
    expect(RUN_LEVEL_DAMAGE_PER_LEVEL).toBe(0.03);
    expect(RUN_LEVEL_HP_PER_LEVEL).toBe(0.005);
    expect(BASE_LEVEL_UP_HEAL_PCT).toBe(0.3);
    expect(RUN_LEVEL_CARD_CHOICES).toBe(3);
  });
});
