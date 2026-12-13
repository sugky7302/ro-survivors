import { describe, expect, it } from 'vitest';
import { getMap, mapThemeCellsUrl } from '../../maps';
import {
  TOWER_BLOCKS, TOWER_RULES, appendReplayInput, createTowerProgress, formatReplayClock,
  mergeLocalTowerReplay, parseLocalTowerReplays, readTowerProgress, recordTowerRunProgress,
  resetTowerUpgrades, sampleReplayInputAtTick, totalReplayTicks, towerAvailablePoints,
  towerComboMultiplier, towerFloorSpec, towerKillScore, towerMaximumFloor, towerPointReward,
  towerUpgradeCost, upgradeTower, type LocalTowerReplay, type TowerReplayInputRun,
} from './index';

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

  it('readTowerProgress 保留 ups 與 skills，recordTowerRunProgress 寫回最佳樓層與點數', () => {
    const parsed = readTowerProgress({
      reached: 11,
      best: 10,
      earned: 20,
      spent: 4,
      ups: { damage: 3, unknown: 99 },
      skills: ['bash', 'magnum_break', 'bash'],
    });
    expect(parsed?.ups).toEqual({ damage: 3 });
    expect(parsed?.skills).toEqual(['bash', 'magnum_break']);

    const updated = recordTowerRunProgress(parsed!, 50, 15);
    expect(updated.best).toBe(50);
    expect(updated.reached).toBe(51);
    expect(updated.earned).toBe(35);
    expect(updated.ups).toEqual({ damage: 3 });
  });
});

describe('無盡塔與地圖', () => {
  it('所有樓層都能依主題找到地板格檔案', () => {
    const themes = getMap('endless')?.themes;
    for (let floor = 1; floor <= TOWER_BLOCKS.length * TOWER_RULES.floorsPerBlock; floor++) {
      const spec = towerFloorSpec(floor)!;
      const theme = themes?.find(({ id }) => id === spec.themeId);
      expect(theme).toBeDefined();
      expect(mapThemeCellsUrl(spec.mapId, spec.themeId)).toBe('assets/maps/endless/' + theme!.cells);
    }
  });
});

describe('無盡塔重播', () => {
  it('以連續相同方向的 tick 數壓縮輸入，依重播頻率換算時間', () => {
    const runs: TowerReplayInputRun[] = [];
    appendReplayInput(runs, 1, 0);
    appendReplayInput(runs, 0.8, 0);
    appendReplayInput(runs, 0, -1);
    expect(runs).toEqual([
      { moveX: 1, moveY: 0, ticks: 2 },
      { moveX: 0, moveY: -1, ticks: 1 },
    ]);
    expect(totalReplayTicks(runs)).toBe(3);
    expect(sampleReplayInputAtTick(runs, 1)).toEqual({ moveX: 1, moveY: 0 });
    expect(sampleReplayInputAtTick(runs, 2)).toEqual({ moveX: 0, moveY: -1 });
    expect(formatReplayClock(900)).toBe('0:30');
    expect(formatReplayClock(1800, 1 / 60)).toBe('0:30');
  });

  it('按角色分開排名，覆寫相同識別碼，並保留其他角色的紀錄', () => {
    const replay: LocalTowerReplay = {
      id: 'demo-1',
      characterId: 'hero-1',
      characterName: 'KnightQA',
      job: 'swordsman',
      promotion: 'knight',
      startedAt: 1700000000000,
      startFloor: 1,
      maxFloor: 60,
      floorReached: 12,
      score: 48500,
      seed: 12345,
      totalTicks: 3,
      runs: [{ moveX: 1, moveY: 0, ticks: 3 }],
      picks: [{ tick: 2, choiceIndex: 0 }],
      build: {
        level: 50,
        jobLevel: 50,
        stats: { str: 50 },
        talents: {},
        skills: ['bash'],
        towerUps: { damage: 2 },
        equippedItemIds: [1104],
      },
    };
    const affixLoadout = { equipped: { weapon: 'missing' }, gear: [] };
    expect(parseLocalTowerReplays(JSON.stringify([{ ...replay, affixLoadout }]))).toEqual([]);
    const other = { ...replay, characterId: 'hero-2', id: 'other' };
    const lower = { ...replay, id: 'lower', floorReached: 11, score: 99999 };
    const best = { ...replay, score: 50000, startedAt: replay.startedAt + 1 };
    const kept = mergeLocalTowerReplay([replay, other, lower], best, 1);
    expect(kept).toEqual([best, other]);
    expect(parseLocalTowerReplays(JSON.stringify(kept)).map(({ id }) => id)).toEqual([best.id, other.id]);
  });
});
