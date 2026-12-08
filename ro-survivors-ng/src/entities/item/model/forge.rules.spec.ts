import { describe, expect, it } from 'vitest';
import { FORGE_MILESTONES, FORGE_QUALITIES, FORGE_RANDOM_STATS, ForgeQuality } from './forge.data';
import {
  attemptForge, forgeQualityAt, forgeRefineMultiplier, forgeStepAt,
  readForgeState, rollForgePilot, selectForgeAffix,
} from './forge.rules';
import { computeRefinedBaseStats } from './refine.rules';
import type { GearInstance } from './types';

describe('方案 C 裝備規則', () => {
  it.each(Object.values(ForgeQuality))('由品質 %s 驗證 +0 至 +15', (start) => {
    let gear: GearInstance = {
      uid: 'pilot', itemId: 2104, cards: [], refine: 0, quality: start,
      forge: {
        version: 1, startQuality: start, failures: 0,
        rolls: FORGE_RANDOM_STATS.slice(0, FORGE_QUALITIES[start].random)
          .map((stat) => ({ stat, tierRoll: 0.2, valueRoll: 0.5 })),
      },
    };
    const expected: readonly number[] = [1, 1.04, 1.08, 1.12, 1.16, 1.22, 1.28, 1.34, 1.46, 1.58, 1.70, 1.74, 1.79, 1.84, 1.90, 1.96];
    for (let level = 0; level <= 15; level++) {
      const quality = Math.min(6, start + FORGE_MILESTONES.filter((step) => step <= level).length);
      expect(forgeQualityAt(start, level)).toBe(quality);
      expect(gear.refine).toBe(level);
      expect(gear.quality).toBe(quality);
      expect(forgeRefineMultiplier(level)).toBe(expected[level]);
      expect(computeRefinedBaseStats(gear).def).toBeGreaterThan(0);
      const state = readForgeState(gear)!;
      const rule = FORGE_QUALITIES[gear.quality as ForgeQuality];
      expect(state.rolls).toHaveLength(rule.random);
      if (level === 15) break;
      const next = attemptForge(gear, () => 0.1)!;
      expect(next.success).toBe(true);
      gear = next.gear;
      const pending = readForgeState(gear)?.pending;
      if (pending) {
        expect(new Set(pending.choices.map((roll) => roll.skill ?? roll.stat)).size).toBe(3);
        expect(attemptForge(gear, () => 0)).toBeUndefined();
        expect(selectForgeAffix(gear, level, 0)).toBeUndefined();
        gear = selectForgeAffix(gear, pending.level, 0)!;
        expect(readForgeState(gear)?.rolls.slice(0, state.rolls.length)).toEqual(state.rolls);
        expect(selectForgeAffix(gear, pending.level, 0)).toBeUndefined();
      }
      const newRule = FORGE_QUALITIES[gear.quality as ForgeQuality];
      expect(gear.affixes).toHaveLength(newRule.fixed + newRule.random);
      for (const { stat, value } of gear.affixes ?? []) {
        const shownValue = stat === 'armor' ? value * 10 : stat === 'skill' ? value * 100 : value;
        expect(shownValue).toBeCloseTo(Math.round(shownValue), 8);
      }
    }
    expect(attemptForge(gear, () => 0)).toBeUndefined();
  });

  it('測試掉落只影響指定基底。普通掉落可擲成粗糙', () => {
    const gear = { uid: 'pilot', itemId: 2104, cards: [], quality: ForgeQuality.Common };
    expect(rollForgePilot(gear, () => 0.1499)?.quality).toBe(ForgeQuality.Poor);
    expect(rollForgePilot(gear, () => 0.15)?.quality).toBe(ForgeQuality.Common);
    expect(rollForgePilot({ ...gear, itemId: 1104 }, () => 0)).toBeUndefined();
    expect(rollForgePilot({ ...gear, quality: ForgeQuality.Heirloom }, () => 0)).toBeUndefined();
    expect(readForgeState(gear)).toBeUndefined();
  });

  it('逐級使用規格中的成功率、材料數與 Zeny', () => {
    const steps = Array.from({ length: 15 }, (_, index) => forgeStepAt(index + 1)!);
    expect(steps.map(({ chance }) => chance)).toEqual([100, 100, 100, 100, 90, 80, 70, 65, 60, 55, 50, 45, 40, 35, 30]);
    expect(steps.map(({ count }) => count)).toEqual([1, 1, 1, 2, 1, 1, 2, 1, 1, 2, 1, 2, 2, 3, 4]);
    expect(steps.map(({ zeny }) => zeny)).toEqual([25, 40, 55, 75, 110, 150, 220, 300, 420, 600, 1200, 1600, 2200, 3000, 4000]);
  });
});
