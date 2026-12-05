import { describe, expect, it } from 'vitest';
import {
  TOWER_BLOCKS,
  towerComboMultiplier,
  towerFloorSpec,
  towerKillScore,
  towerMaximumFloor,
  towerPointReward,
} from './floors';
import {
  createTowerProgress,
  resetTowerUpgrades,
  towerAvailablePoints,
  towerUpgradeCost,
  upgradeTower,
} from './progress';

describe('tower 樓層公式', () => {
  it('towerMaximumFloor 依擊敗 MVP 開放', () => {
    expect(towerMaximumFloor({ advanced: false, defeatedMvpIds: [] })).toBe(0);
    const ids = TOWER_BLOCKS.map((b) => b.mvpId);
    expect(towerMaximumFloor({ advanced: true, defeatedMvpIds: ids })).toBe(TOWER_BLOCKS.length * 10);
  });

  it('towerPointReward：第 1 層 1 點、第 5 層 +1、第 10 層 +3', () => {
    expect(towerPointReward(1)).toBe(1);
    expect(towerPointReward(5)).toBe(2);
    expect(towerPointReward(10)).toBe(4);
    expect(towerPointReward(11)).toBe(2);
  });

  it('towerComboMultiplier：每 20 連 +0.1，最高 3', () => {
    expect(towerComboMultiplier(0)).toBe(1);
    expect(towerComboMultiplier(20)).toBeCloseTo(1.1);
    expect(towerComboMultiplier(1000)).toBe(3);
  });

  it('towerKillScore：mob/mini/mvp 基分與樓層成長', () => {
    expect(towerKillScore('mob', 1)).toBe(10);
    expect(towerKillScore('mvp', 1)).toBe(2500);
    expect(towerKillScore('mini', 1)).toBe(400);
  });

  it('towerFloorSpec：第 10 層為 MVP 層、120 秒', () => {
    const spec = towerFloorSpec(10);
    expect(spec?.mvp).toBe(true);
    expect(spec?.seconds).toBe(120);
    expect(spec?.bosses.some((b) => b.kind === 'mvp')).toBe(true);
  });

  it('towerFloorSpec：一般層 60 秒', () => {
    const spec = towerFloorSpec(1);
    expect(spec?.mvp).toBe(false);
    expect(spec?.seconds).toBe(60);
  });
});

describe('tower 強化', () => {
  it('towerUpgradeCost：基價 1 的第一階為 1', () => {
    expect(towerUpgradeCost('damage', 0)).toBe(1);
  });

  it('upgradeTower 消耗塔點並升階', () => {
    const progress = { ...createTowerProgress(), earned: 10 };
    const result = upgradeTower(progress, 'damage');
    expect(result.progress.ups['damage']).toBe(1);
    expect(towerAvailablePoints(result.progress)).toBe(9);
  });

  it('resetTowerUpgrades 消耗 500 卡普拉', () => {
    const progress = { ...createTowerProgress(), earned: 10, spent: 5, ups: { damage: 2 } };
    const result = resetTowerUpgrades(progress, 500);
    expect(result.progress.spent).toBe(0);
    expect(result.kafra).toBe(0);
  });
});
