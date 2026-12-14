import { expect, it } from 'vitest';
import { hasteFactor } from '../combat/cast-time';
import { initialStats } from './character-growth.rules';
import {
  AREA_CURVE, REACH_SPEED_CAP, basicAttackPower, combatPower, diminishCombatBonus,
  estimateIncomingHit, estimatePlayerHit, overlevelExpMultiplier, primaryCombatPreview,
} from './combat-preview';

it('依基礎素質與裝備計算各種威力及詠唱時間', () => {
  const preview = primaryCombatPreview({ ...initialStats(), str: 10, dex: 50 }, 80, 80, 2, 130);
  expect(preview.meleeAtk).toBe(94);
  expect(preview.rangedAtk).toBe(150);
  expect(preview.powerMelee).toBe(combatPower(94, 1) * 1.25);
  expect(preview.basicMeleePower).toBeCloseTo(Math.sqrt(combatPower(94, 1)) * 1.25);
  expect(preview.basicMeleePower).toBe(basicAttackPower(94, 2));
  expect(preview.singleCastSec).toBeCloseTo(0.99);
  expect(preview.areaCastSec).toBeCloseTo(5 * (1 - 50.5 / 150));
  expect(preview.maxHp).toBe(131);
});

it('以固定的範圍估算一般傷害與爆擊，並分開計算實際受擊與平均值', () => {
  const hit = estimatePlayerHit(100, 1, 0, 0);
  expect(hit.low).toBe(90);
  expect(hit.high).toBeCloseTo(110);
  expect(hit.critLow).toBe(144);
  expect(estimateIncomingHit(80, 2, 0.1, 0.2, 0.05).landed).toBe(56);
  expect(estimateIncomingHit(80, 2, 0.1, 0.2, 0.05).average).toBeCloseTo(53.2);
});

it('依各自規則計算區域、射程、冷卻及 EXP 曲線', () => {
  expect(diminishCombatBonus(0.5, AREA_CURVE)).toBe(0.5);
  expect(diminishCombatBonus(1, AREA_CURVE)).toBeCloseTo(0.94375);
  expect(diminishCombatBonus(2, [0, REACH_SPEED_CAP])).toBe(1);
  expect(hasteFactor(1)).toBe(0.5);
  expect(overlevelExpMultiplier(10, 11)).toBe(1);
  expect(overlevelExpMultiplier(13, 10)).toBe(0.125);
  expect(overlevelExpMultiplier(50, 10)).toBe(0.01);
});
