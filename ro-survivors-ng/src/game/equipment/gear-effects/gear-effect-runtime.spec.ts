import { describe, expect, it } from 'vitest';

import {
  afterimageStepCooldownCut,
  applyHunterInstinct,
  applySpark,
  artisanStrike,
  bloodDebtMultiplier,
  coinMagnetExtraZeny,
  frostCoffinDamage,
  frostCoffinRadius,
  galeDodgeChance,
  hoardGemMultiplier,
  hunterInstinctLootBonus,
  mitigateIncomingDamage,
  refreshVigil,
  silentWatchShield,
  skyrendSplit,
  stigmataBonus,
  tickGearEffectState,
} from './gear-effect-runtime';
import { createGearEffectState } from './gear-effect-state';

const ALL = [
  'vigil', 'gale_afterimage', 'hunter_instinct', 'coin_magnet', 'blood_debt', 'stigmata', 'resolve', 'spark',
  'skyrend', 'frost_coffin', 'artisan_strike', 'hoard', 'afterimage_step', 'silent_watch',
];

describe('傳說小幅效果', () => {
  it('守夜：受傷後刷新 5 秒，期間受到的傷害 ÷1.06', () => {
    const state = createGearEffectState();
    expect(mitigateIncomingDamage(state, ALL, 100).damage).toBe(100);
    expect(refreshVigil(state, ALL)).toBe(true);
    expect(state.timers['vigil']).toBe(5000);
    expect(mitigateIncomingDamage(state, ALL, 106).damage).toBeCloseTo(100);
    tickGearEffectState(state, 5000, 0);
    expect(mitigateIncomingDamage(state, ALL, 106).damage).toBeCloseTo(106);
  });

  it('疾風殘影：移速加成不足門檻不給閃避', () => {
    const state = createGearEffectState();
    expect(galeDodgeChance(state, ALL, 0.05)).toBe(0);
    expect(galeDodgeChance(state, ALL, 0.08)).toBeCloseTo(0.04);
  });

  it('獵人的直覺：只有菁英擊殺才觸發，10 秒後失效', () => {
    const state = createGearEffectState();
    expect(applyHunterInstinct(state, ALL, false)).toBe(0);
    expect(applyHunterInstinct(state, ALL, true)).toBeCloseTo(0.12);
    expect(hunterInstinctLootBonus(state)).toBeCloseTo(0.12);
    tickGearEffectState(state, 10_000, 0);
    expect(hunterInstinctLootBonus(state)).toBe(0);
  });

  it('金幣磁石：20% 機率額外 +1', () => {
    const state = createGearEffectState();
    expect(coinMagnetExtraZeny(state, ALL, 0.5)).toBe(0);
    expect(coinMagnetExtraZeny(state, ALL, 0.1)).toBe(1);
    expect(state.totals['coin_magnet']).toBe(1);
  });

  it('血債：生命低於 35% 時技能傷害 +10%', () => {
    const state = createGearEffectState();
    expect(bloodDebtMultiplier(state, ALL, 50, 100)).toBe(1);
    expect(bloodDebtMultiplier(state, ALL, 30, 100)).toBeCloseTo(1.1);
  });

  it('聖痕：治療時額外 4% 最大生命', () => {
    const state = createGearEffectState();
    expect(stigmataBonus(state, ALL, 1000)).toBeCloseTo(40);
  });

  it('決意：5 秒未受傷後下一次受傷 −15%，只吃一次', () => {
    const state = createGearEffectState();
    state.timers['resolve'] = 1;
    expect(mitigateIncomingDamage(state, ALL, 100).damage).toBeCloseTo(85);
    state.timers['resolve'] = 1;
    expect(mitigateIncomingDamage(state, ALL, 100).damage).toBeCloseTo(85);
    // 第二次沒有重新武裝就沒有減傷。
    expect(mitigateIncomingDamage(state, ALL, 100).damage).toBeCloseTo(100);
  });

  it('星火：暴擊後 4 秒內攻速 +4%', () => {
    const state = createGearEffectState();
    expect(applySpark(state, ALL)).toBeCloseTo(0.04);
    expect(state.timers['spark']).toBe(4000);
  });
});

describe('遺物改變玩法效果', () => {
  it('裂空兩版皆為 2 枚、±25°，分別維持 50% 與 30% 傷害', () => {
    const state = createGearEffectState();
    const split = skyrendSplit(state, ALL, false);
    expect(split?.count).toBe(2);
    expect(split?.angleRad).toBeCloseTo((25 * Math.PI) / 180);
    expect(split?.damageFactor).toBeCloseTo(0.5);
    expect(skyrendSplit(state, ALL, true)).toBeUndefined();
    expect(skyrendSplit(state, ALL, false, 2)?.damageFactor).toBeCloseTo(0.3);
  });

  it('霜棺版 1 保留傷害倍率與三秒冷卻，版 2 保留首領上限並忽略舊冷卻', () => {
    const state = createGearEffectState();
    expect(frostCoffinDamage(state, ALL, 1_000_000, 100, true)).toBe(300);
    expect(frostCoffinDamage(state, ALL, 1000, 100, false)).toBe(0);
    tickGearEffectState(state, 3000, 0);
    expect(frostCoffinDamage(state, ALL, 1000, 100, false)).toBe(200);
    expect(frostCoffinDamage(state, ALL, 1000, 100, false, 2)).toBe(80);
    expect(frostCoffinDamage(state, ALL, 1_000_000, 100, true, 2)).toBe(300);
    const fresh = createGearEffectState();
    expect(frostCoffinDamage(fresh, ALL, 1000, 100, false, 2)).toBe(80);
    expect(fresh.cooldowns['frost_coffin']).toBeUndefined();
  });

  it('霜棺碰撞半徑依當局版號決定', () => {
    expect(frostCoffinRadius(1)).toBe(80);
    expect(frostCoffinRadius(2)).toBe(100);
  });

  it('版 1 匠擊每第 7 次普攻改為範圍打擊', () => {
    const state = createGearEffectState();
    for (let i = 1; i <= 6; i++) expect(artisanStrike(state, ALL)).toBeUndefined();
    expect(artisanStrike(state, ALL)?.radiusFactor).toBeCloseTo(1.25);
    expect(artisanStrike(state, ALL)).toBeUndefined();
  });

  it('舊版囤積放大每組第五顆結晶', () => {
    const state = createGearEffectState();
    for (let i = 1; i <= 4; i++) expect(hoardGemMultiplier(state, ALL)).toBe(1);
    expect(hoardGemMultiplier(state, ALL)).toBe(3);
    expect(hoardGemMultiplier(state, ALL)).toBe(1);
  });

  it.each([
    { rules: 1, cooldown: 4000, cut: 0.2 },
    { rules: 2, cooldown: 3000, cut: 0.4 },
  ] as const)(
    '版 $rules 殘影步按比例 $cut 縮短冷卻，並等待 $cooldown 毫秒',
    ({ rules, cooldown, cut }) => {
      const state = createGearEffectState();
      expect(afterimageStepCooldownCut(state, ALL, rules)).toBeCloseTo(cut);
      tickGearEffectState(state, cooldown - 1, 0);
      expect(afterimageStepCooldownCut(state, ALL, rules)).toBe(0);
      tickGearEffectState(state, 1, 0);
      expect(afterimageStepCooldownCut(state, ALL, rules)).toBeCloseTo(cut);
    },
  );

  it.each([{ rules: 1, shield: 100 }, { rules: 2, shield: 25 }] as const)(
    '版 $rules 靜默守望靜止 2 秒給予 $shield 護盾，離開靜止後可再次觸發',
    ({ rules, shield }) => {
      const state = createGearEffectState();
      expect(silentWatchShield(state, ALL, 1500, 1000, rules)).toBe(0);
      expect(silentWatchShield(state, ALL, 2000, 1000, rules)).toBeCloseTo(shield);
      expect(silentWatchShield(state, ALL, 3000, 1000, rules)).toBe(0);
      tickGearEffectState(state, 16, 0);
      expect(silentWatchShield(state, ALL, 2100, 1000, rules)).toBeCloseTo(shield);
    },
  );
});

describe('沒有裝備效果時', () => {
  it('所有規則都不作用也不計數', () => {
    const state = createGearEffectState();
    expect(mitigateIncomingDamage(state, [], 100).damage).toBe(100);
    expect(galeDodgeChance(state, [], 0.2)).toBe(0);
    expect(stigmataBonus(state, [], 1000)).toBe(0);
    expect(applySpark(state, [])).toBe(0);
    expect(bloodDebtMultiplier(state, [], 10, 100)).toBe(1);
    expect(coinMagnetExtraZeny(state, [], 0)).toBe(0);
    expect(hoardGemMultiplier(state, [])).toBe(1);
    expect(frostCoffinDamage(state, [], 1000, 100, false)).toBe(0);
    expect(skyrendSplit(state, [], false)).toBeUndefined();
    expect(artisanStrike(state, [])).toBeUndefined();
    expect(afterimageStepCooldownCut(state, [])).toBe(0);
    expect(silentWatchShield(state, [], 5000, 1000)).toBe(0);
    expect(state.totals).toEqual({});
  });
});
