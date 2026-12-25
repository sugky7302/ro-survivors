import { describe, expect, it } from 'vitest';
import { expeditionStats, fieldDropDiscovery, type ExpeditionBaseStats } from './expedition-stats';

const base: ExpeditionBaseStats = {
  level: 1, hpAtLevelOne: 100, atk: 80, matk: 100, def: 0, mdef: 0,
  regen: 2, potionBonus: 0, stats: { str: 0, agi: 0, vit: 0, int: 0, dex: 0, luk: 0 },
};

describe('出征六素質', () => {
  it.each([[0, 0], [50, 50], [99, 99], [100, 100], [101, 100 + 100 / 101],
    [150, 400 / 3], [200, 150]])('總幸運 %i 只對經濟收益遞減', (luk, effective) => {
    const result = expeditionStats(base, [{ luk }]);
    expect(result.goldBonus).toBeCloseTo(effective * 0.003, 10);
    expect(result.discoveryBonus).toBeCloseTo(effective * 0.002, 10);
    expect(result.perfectFlee).toBe(Math.floor(luk / 10));
    expect(result.critBonus).toBeCloseTo(luk * 0.003);
    expect(result.scaling.luk).toBeCloseTo(1 + luk * 0.005);
    expect(result).toMatchObject({ meleeAtk: 80, rangedAtk: 80, matk: 100 });
  });

  it('裝備與料理跨越 100 點後重算一次，移除後回復原值', () => {
    const sources = [{ luk: 99 }, { luk: 2 }];
    const first = expeditionStats(base, sources);
    expect(expeditionStats(base, sources)).toEqual(first);
    expect(first).toEqual(expeditionStats(base, [{ luk: 101 }]));
    expect(expeditionStats(base, sources.slice(0, 1)).perfectFlee).toBe(9);
    expect(base.stats.luk).toBe(0);
  });

  it('每級增加基礎生命後再計體質，藥水與自然恢復分開', () => {
    for (const level of [1, 2, 4, 100, 101]) {
      const result = expeditionStats({ ...base, level }, [{ vit: 10, int: 2 }]);
      expect(result.maxHp).toBe(Math.round((100 + (level - 1) * 5) * 1.1));
      expect(result.def).toBe(Math.floor(level / 2) + 5);
      expect(result.mdef).toBe(Math.floor(level / 4) + 4);
      expect(result).toMatchObject({ regen: 2, potionMult: 1.2 });
    }
  });

  it('近戰、遠程與魔法分開計算，靈巧不改變攻速', () => {
    const before = expeditionStats(base, [{ str: 100, int: 100, agi: 25 }]);
    const after = expeditionStats(base, [{ ...before.totals, dex: 200 }]);
    expect(after).toMatchObject({ meleeAtk: 220, rangedAtk: 360, matk: 300, aspdBonus: 13, castPoints: 250 });
    expect(before.aspdBonus).toBe(after.aspdBonus);
    expect(before.rangedAtk).toBe(80);
  });
});

describe('裝備掉落尋寶', () => {
  it.each([
    [0, 0], [0.199, 0.199], [0.20, 0.20], [0.56, 0.20],
    [-0.10, 0], [NaN, 0], [Infinity, 0], [-Infinity, 0],
  ])('裝備原值 %s 在新局採計 %s，舊局沿用 LUK 與套裝', (gearDiscovery, appliedGear) => {
    const stats = { gearDiscovery, luckDiscoveryBonus: 0.21 };
    expect(fieldDropDiscovery(stats, 1)).toMatchObject({ appliedGear, total: 0.21 + appliedGear });
    expect(fieldDropDiscovery(stats)).toMatchObject({ appliedGear: 0, total: 0.21 });
  });
});
