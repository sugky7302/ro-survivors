import { expect, it } from 'vitest';
import { damageNumberColor, damageNumberPose, NumberKind, NUMBER_MOTION } from './critical-number-style';

it('damageNumberColor：暴擊黃、毒紫、玩家受擊紅、一般白', () => {
  expect(damageNumberColor({ type: 'heal', x: 0, y: 0, amount: 1 })).toBe('#00ff00');
  expect(
    damageNumberColor({ type: 'damage', x: 0, y: 0, amount: 1, crit: true, isPlayerTarget: false, skillId: 'a' }),
  ).toBe('#ffe066');
  expect(
    damageNumberColor({ type: 'damage', x: 0, y: 0, amount: 1, crit: false, isPlayerTarget: true, skillId: 'a' }),
  ).toBe('#ff0000');
  expect(damageNumberColor({
    type: 'damage', x: 0, y: 0, amount: 1, crit: false, isPlayerTarget: true, skillId: 'a', status: 'poison',
  })).toBe('#ff0000');
});

it.each(Object.values(NumberKind))('%s 維持全不透明至指定時點，並在壽命結束時消失', kind => {
  const { life, fade } = NUMBER_MOTION[kind];
  const sample = (ms: number) => damageNumberPose(kind, ms, 0, false, false);
  expect(sample(life * fade).opacity).toBeCloseTo(1);
  expect(sample(life * (1 + fade) / 2).opacity).toBeCloseTo(0.5);
  expect(sample(life).opacity).toBe(0);
});

it('普攻、連擊、星芒和總傷使用獨立曲線，速度以畫面像素每秒取樣', () => {
  const sample = (kind: NumberKind, ms: number) => damageNumberPose(kind, ms, 40, false, false);
  expect(sample(NumberKind.Normal, 80).scale).toBeCloseTo(1.2075);
  expect(sample(NumberKind.Normal, 500)).toMatchObject({ drift: 20, lift: 21.25 });
  expect(sample(NumberKind.Hit, 60).scale).toBeCloseTo(1.1875);
  expect(sample(NumberKind.Hit, 650).scale).toBeCloseTo(0.625);
  for (const ms of [0, 65, 120, 300, 700, 1499, 1500]) {
    expect(sample(NumberKind.Burst, ms)).toEqual(sample(NumberKind.Critical, ms));
  }
  expect(sample(NumberKind.Burst, 300).lift).toBeCloseTo(sample(NumberKind.Critical, 300).lift);
  expect(sample(NumberKind.Critical, 0).scale).toBeCloseTo(0.4);
  expect(sample(NumberKind.Critical, 65).scale).toBeCloseTo(1.72, 1);
  expect(sample(NumberKind.Critical, 120).scale).toBeCloseTo(1.294);
  expect(sample(NumberKind.Critical, 1500).scale).toBeCloseTo(0.65);
  // 暴擊沿用原作弧線：先上揚、再落到起點下方，並向旁飄移且線性淡出。
  expect(sample(NumberKind.Critical, 500)).toMatchObject({ drift: 20 });
  expect(sample(NumberKind.Critical, 500).lift).toBeGreaterThan(0);
  expect(sample(NumberKind.Critical, 1200).lift).toBeLessThan(0);
  expect(sample(NumberKind.Critical, 750).opacity).toBeCloseTo(0.5);
  expect(sample(NumberKind.Total, 70).scale).toBeCloseTo(1.5);
  expect(sample(NumberKind.Total, 600).scale).toBeCloseTo(1.25);
  expect(sample(NumberKind.Total, 1100).lift).toBeCloseTo(42.1667);
});

it.each([NumberKind.Normal, NumberKind.Hit])('%s 尾段與減少動態模式均放大四分之一', kind => {
  expect(damageNumberPose(kind, NUMBER_MOTION[kind].life, 0, false, false).scale).toBeCloseTo(0.625);
  expect(damageNumberPose(kind, 0, 0, false, true).scale).toBeCloseTo(1.25);
});
