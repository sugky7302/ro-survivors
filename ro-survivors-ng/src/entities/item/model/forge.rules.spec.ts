import { describe, expect, it } from 'vitest';
import {
  FORGE_FIXED_STATS, FORGE_MILESTONES, FORGE_QUALITIES, FORGE_RANDOM_STATS, FORGE_SHIELD_EFFECTS, ForgeQuality,
} from './forge.data';
import {
  attemptForge, forgeAffixAt, forgeQualityAt, forgeRefineMultiplier, forgeStepAt,
  materializeForge,
  normalizeLegacyRelic, readForgeState, rollForgePilot, selectForgeAffix,
} from './forge.rules';
import { repairZeroGearAffixes } from './gear-affix-repair.rules';
import { buildGearAffixLines } from './gear-affix-lines';
import { computeRefinedBaseStats } from './refine.rules';
import { ITEM_TIERS } from './rarity';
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
      const quality = Math.min(ForgeQuality.Artifact, start + FORGE_MILESTONES.filter((step) => step <= level).length);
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

  it.each(Object.values(ForgeQuality))('品質 %s 的各類詞條最低擲值於所有裝備階級均大於零', (quality) => {
    const { fixed, kinds } = FORGE_QUALITIES[quality];
    const fixedRolls = FORGE_FIXED_STATS.slice(0, fixed).map((stat) => ({ stat, tierRoll: 0, valueRoll: 0 }));
    const randomRolls = [
      ...FORGE_RANDOM_STATS.map((stat) => ({ stat })),
      ...FORGE_SHIELD_EFFECTS.filter(({ kind }) => kinds.includes(kind)),
    ].flatMap((effect) => [0, 0.75].map((tierRoll) => ({ ...effect, tierRoll, valueRoll: 0 })));

    for (const { tier } of ITEM_TIERS) {
      const base = { itemId: 2104, tier, uid: 'minimum', cards: [] };
      const affixes = [
        ...fixedRolls.map((roll) => forgeAffixAt(quality, roll, true)),
        ...randomRolls.map((roll) => forgeAffixAt(quality, roll)),
      ];
      expect(affixes.length).toBeGreaterThan(0);
      expect(affixes.every(({ value }) => value > 0)).toBe(true);

      const rolls = FORGE_RANDOM_STATS.slice(0, FORGE_QUALITIES[quality].random)
        .map((stat) => ({ stat, tierRoll: 0, valueRoll: 0 }));
      const gear = materializeForge(base, 0, { version: 1, startQuality: quality, failures: 0, rolls });
      expect(gear.affixes).toHaveLength(fixed + FORGE_QUALITIES[quality].random);
      const lines = buildGearAffixLines(gear, (key) => key);
      expect(lines.every(({ text }) => Number(text.match(/^\+([\d.]+)/)?.[1]) > 0)).toBe(true);
      expect(lines.map(({ source }) => source)).toEqual([
        ...Array(fixed).fill('fixed'),
        ...Array(rolls.length).fill('random'),
      ]);
    }
  });

  it('新制零值還原固定值與同層最低擲值，保留鎖定與其他詞條', () => {
    const quality = ForgeQuality.Rare;
    const gear = materializeForge({ itemId: 2104, uid: 'forge', tier: 3, cards: [] }, 0, {
      version: 1, startQuality: quality, failures: 0, locks: [1],
      rolls: [
        { stat: 'str', tierRoll: 0, valueRoll: 0.9 },
        { stat: 'agi', tierRoll: 0.8, valueRoll: 0.9 },
      ],
    });
    const damaged = { ...gear, affixes: gear.affixes.map((affix, index) =>
      index === 1 || index === 3 ? { ...affix, value: 0 } : affix) };
    const restored = repairZeroGearAffixes(damaged);
    expect(restored.affixes).toEqual([
      ...gear.affixes.slice(0, 3),
      forgeAffixAt(quality, { stat: 'agi', tierRoll: 0.8, valueRoll: 0 }),
    ]);
    expect(readForgeState(restored)).toMatchObject({
      locks: [1], rolls: [gear.forge.rolls[0], { stat: 'agi', tierRoll: 0.8, valueRoll: 0 }],
    });
    expect(restored.quality).toBe(quality);
    expect(repairZeroGearAffixes(restored)).toBe(restored);
  });

  it('測試掉落只影響指定基底。普通掉落可擲成粗糙', () => {
    const gear = { uid: 'pilot', itemId: 2104, cards: [], quality: ForgeQuality.Common };
    expect(rollForgePilot(gear, () => 0.1499)?.quality).toBe(ForgeQuality.Poor);
    expect(rollForgePilot(gear, () => 0.15)?.quality).toBe(ForgeQuality.Common);
    expect(rollForgePilot({ ...gear, itemId: 1104 }, () => 0)).toBeUndefined();
    expect(rollForgePilot({ ...gear, quality: 6 }, () => 0)).toBeUndefined();
    expect(readForgeState(gear)).toBeUndefined();
  });

  it('舊最高品質已付費的第五條候選可在轉成遺物後完成', () => {
    const rolls = FORGE_RANDOM_STATS.slice(0, 4).map((stat) => ({ stat, tierRoll: 0.8, valueRoll: 0.5 }));
    const gear = {
      itemId: 2104, uid: 'legacy', tier: 1, refine: 15, quality: 6, cards: [4001],
      forge: {
        version: 1, startQuality: ForgeQuality.Common, failures: 0, rolls,
        pending: { level: 15, choices: [
          { stat: 'luk', tierRoll: 0.8, valueRoll: 0.5 },
          { stat: 'skillElement', skill: 'fire', tierRoll: 0.1, valueRoll: 0.5 },
          { stat: 'skillElement', skill: 'water', tierRoll: 0.1, valueRoll: 0.5 },
        ] },
      },
    };
    const normalized = normalizeLegacyRelic(gear);
    expect(normalized.quality).toBe(ForgeQuality.Artifact);
    expect(normalized.cards).toEqual(gear.cards);
    expect(readForgeState(normalized)?.pending).toEqual(gear.forge.pending);
    const settled = selectForgeAffix(normalized, 15, 0)!;
    expect(settled.quality).toBe(ForgeQuality.Artifact);
    expect(readForgeState(settled)?.rolls).toHaveLength(5);
    expect(readForgeState(settled)?.pending).toBeUndefined();
    expect(computeRefinedBaseStats(settled).def).toBe(7.3);
  });

  it('逐級使用規格中的成功率、材料數與 Zeny', () => {
    const steps = Array.from({ length: 15 }, (_, index) => forgeStepAt(index + 1)!);
    expect(steps.map(({ chance }) => chance)).toEqual([100, 100, 100, 100, 90, 80, 70, 65, 60, 55, 50, 45, 40, 35, 30]);
    expect(steps.map(({ count }) => count)).toEqual([1, 1, 1, 2, 1, 1, 2, 1, 1, 2, 1, 2, 2, 3, 4]);
    expect(steps.map(({ zeny }) => zeny)).toEqual([25, 40, 55, 75, 110, 150, 220, 300, 420, 600, 1200, 1600, 2200, 3000, 4000]);
  });
});
