import { describe, expect, it } from 'vitest';
import { createMulberry32 } from '@engine';
import { basicAttackOverflowForStats, rawSkillCooldownMs } from './attack-speed';
import { overflowOutcomes, rollOverflow } from './combat-overflow';

/** 以相同種子重跑，容許 50% 分布的有限樣本差異。 */
function sample(value: number, maximum = Infinity) {
  const rng = createMulberry32(123456789);
  const result = new Map<number, number>();
  for (let i = 0; i < 4096; i++) {
    const outcome = rollOverflow(value, rng(), maximum);
    result.set(outcome, (result.get(outcome) ?? 0) + 1);
  }
  return result;
}

describe('固定種子的溢出分布', () => {
  it.each([0, 0.5, 1, 1.25, 2, 2.5, 3])('暴擊率 %s 對應相鄰兩個階級', (value) => {
    const expected = overflowOutcomes(value);
    const result = sample(value);
    expect(result).toEqual(sample(value));
    expect([...result.keys()].sort()).toEqual(expected.map(({ count }) => count).sort());
    for (const { count, chance } of expected) {
      expect(Math.abs(result.get(count)! / 4096 - chance)).toBeLessThan(0.025);
    }
  });

  it.each([0.5, 1, 1.5, 2, 2.5, 3, 4])('多重施放率 %s 的總次數最多四次', (value) => {
    const units = Math.min(value, 3);
    const result = sample(value, 3);
    expect([...result.keys()].sort()).toEqual([...new Set([Math.floor(units), Math.ceil(units)])]);
    const mean = [...result].reduce((sum, [extra, count]) => sum + (extra + 1) * count / 4096, 0);
    expect(Math.abs(mean - (1 + units))).toBeLessThan(0.025);
  });

  it('整階邊界及同一次暴擊倍率使用一個取樣', () => {
    expect(rollOverflow(1.25, 0.25)).toBe(1);
    expect(rollOverflow(1.25, 0.24)).toBe(2);
    expect(rollOverflow(2.5, 0.5)).toBe(2);
  });
});

it('正式普攻與分項先合併加速再計算溢出，忽略臨時速率時保留技能加速', () => {
  const spec = { cdBase: 0.6 };
  const stats = { haste: 1 };
  const buffs = { haste: 25, adrenaline: 25, basicAttackRate: 2 };
  expect(rawSkillCooldownMs(spec, stats, buffs, 0.5)).toBeCloseTo(200);
  expect(basicAttackOverflowForStats(spec, stats, buffs, 0.5)).toMatchObject({ capped: true, cooldownMs: 140 });
  expect(basicAttackOverflowForStats(spec, stats, buffs, 0.5, /* includeTemporaryRate= */ false))
    .toMatchObject({ capped: false, cooldownMs: 200, damageMultiplier: 1 });
});
