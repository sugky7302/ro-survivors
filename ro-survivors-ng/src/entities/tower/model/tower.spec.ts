import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBrowserStorage } from '@shared/lib/storage';
import {
  TOWER_BLOCKS,
  towerComboMultiplier,
  towerFloorSpec,
  towerKillScore,
  towerMaximumFloor,
  towerPointReward,
} from './floors';
import {
  TOWER_SPEED_STORAGE_KEY,
  createTowerProgress,
  nextTowerSpeed,
  readTowerProgress,
  readTowerSpeed,
  recordTowerRunProgress,
  resetTowerUpgrades,
  towerAvailablePoints,
  towerUpgradeCost,
  upgradeTower,
  writeTowerSpeed,
} from './progress';
import {
  TOWER_REPLAY_STORAGE_KEY,
  appendReplayInput,
  bestTowerRecordForCharacter,
  findLocalTowerReplay,
  formatReplayClock,
  readLocalTowerReplays,
  removeOutdatedTowerReplays,
  sampleReplayInputAtTick,
  saveLocalTowerReplay,
  totalReplayTicks,
} from './local-replay';
import type { LocalTowerReplay, TowerReplayInputRun } from './types';

afterEach(() => sessionStorage.clear());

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

  it('塔內倍速（1x/2x/4x）持久化於 ro-survivors:tower-speed', () => {
    const storage = createBrowserStorage(() => sessionStorage);
    expect(readTowerSpeed(storage)).toBe(1);
    expect(nextTowerSpeed(1)).toBe(2);
    expect(nextTowerSpeed(2)).toBe(4);
    expect(nextTowerSpeed(4)).toBe(1);

    writeTowerSpeed(storage, 4);
    expect(storage.read(TOWER_SPEED_STORAGE_KEY)).toBe('4');
    expect(readTowerSpeed(storage)).toBe(4);
  });

  it('本機重播紀錄 RLE 編解碼與儲存（AD-8：零網路請求）', () => {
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

    const storage = createBrowserStorage(() => sessionStorage);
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
      runs,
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
    saveLocalTowerReplay(storage, replay);
    expect(storage.read(TOWER_REPLAY_STORAGE_KEY)).toContain('"demo-1"');
    expect(readLocalTowerReplays(storage)).toHaveLength(1);
    expect(findLocalTowerReplay(storage, 'demo-1')?.score).toBe(48500);
    expect(bestTowerRecordForCharacter(readLocalTowerReplays(storage), 'hero-1')?.floor).toBe(12);
    saveLocalTowerReplay(storage, { ...replay, id: 'demo-60', tickRate: 60, skillPoolRules: 1, earlyExpRules: 1 });
    expect(findLocalTowerReplay(storage, 'demo-1')?.tickRate).toBeUndefined();
    expect(findLocalTowerReplay(storage, 'demo-60')).toMatchObject({ tickRate: 60, skillPoolRules: 1, earlyExpRules: 1 });
    expect(findLocalTowerReplay(storage, 'demo-1')?.skillPoolRules).toBeUndefined();
    expect(findLocalTowerReplay(storage, 'demo-1')?.earlyExpRules).toBeUndefined();
    expect(findLocalTowerReplay(storage, 'demo-1')?.damagePotionRules).toBeUndefined();
    expect(findLocalTowerReplay(storage, 'demo-1')?.meatPickupRules).toBeUndefined();
    expect(findLocalTowerReplay(storage, 'demo-1')?.relicRuneRules).toBeUndefined();
    expect(findLocalTowerReplay(storage, 'demo-1')?.stageRampRules).toBeUndefined();
    expect(findLocalTowerReplay(storage, 'demo-1')?.skillAtomsRules).toBeUndefined();
    expect(findLocalTowerReplay(storage, 'demo-1')?.multiTargetRules).toBeUndefined();
    expect(findLocalTowerReplay(storage, 'demo-1')?.expansionGearRules).toBeUndefined();
    const affixLoadout = {
      equipped: { weapon: 'new' },
      gear: [{ uid: 'new', itemId: 1107, cards: [null], affixPoolRules: 1, affixes: [{ stat: 'critDmg', value: 0.06 }] }],
    };
    expect(findLocalTowerReplay(storage, 'demo-1')?.affixPoolRules).toBeUndefined();
    expect(findLocalTowerReplay(storage, 'demo-1')?.skillLevelAffixRules).toBeUndefined();
    const modernRules = {
      overflowRules: 1, skillPoolRules: 1, earlyExpRules: 1,
      damagePotionRules: 1, deityCombatRules: 1, meatPickupRules: 1, bossLootRules: 1, relicRuneRules: 1,
      affixPoolRules: 1, skillLevelAffixRules: 1, standaloneBalanceRules: 1, expansionGearRules: 1, affixLoadout,
      stageMixPoolRules: 1, monsterScalingRules: 1, stageRampRules: 1, projectileTargetsRules: 1, skillAtomsRules: 1,
    } as const;
    saveLocalTowerReplay(storage, { ...replay, id: 'demo-modern', ...modernRules });
    expect(findLocalTowerReplay(storage, 'demo-modern')).toMatchObject({
      ...modernRules, seed: replay.seed, picks: replay.picks,
    });
    saveLocalTowerReplay(storage, { ...replay, id: 'demo-projectiles', ...modernRules, skillAtomsRules: 2 });
    expect(findLocalTowerReplay(storage, 'demo-projectiles')).toMatchObject({ ...modernRules, skillAtomsRules: 2 });
    expect(findLocalTowerReplay(storage, 'demo-projectiles')?.multiTargetRules).toBeUndefined();
    saveLocalTowerReplay(storage, { ...replay, id: 'demo-area', ...modernRules, skillAtomsRules: 3 });
    expect(findLocalTowerReplay(storage, 'demo-area')).toMatchObject({ ...modernRules, skillAtomsRules: 3 });
    saveLocalTowerReplay(storage, { ...replay, id: 'demo-strikes', ...modernRules, skillAtomsRules: 4, multiTargetRules: 1 });
    expect(findLocalTowerReplay(storage, 'demo-strikes')).toMatchObject({
      ...modernRules, skillAtomsRules: 4, multiTargetRules: 1, seed: replay.seed, picks: replay.picks,
    });
    expect(findLocalTowerReplay(storage, 'demo-modern')?.multiTargetRules).toBeUndefined();
    saveLocalTowerReplay(storage, { ...replay, id: 'demo-effect-2', ...modernRules, gearEffectRules: 2 }, 10);
    expect(findLocalTowerReplay(storage, 'demo-effect-2')).toMatchObject({ ...modernRules, gearEffectRules: 2 });
  });

  it('舊塔樓重播與其衍生最佳紀錄只清除一次，保留目前和較新版本', () => {
    const storage = createBrowserStorage(() => sessionStorage);
    const currentBossRules = 16;
    const build = { level: 1, jobLevel: 1, stats: {}, talents: {}, skills: [], towerUps: {}, equippedItemIds: [] };
    const base = {
      id: 'untagged', characterId: 'hero-1', characterName: '勇者', job: 'swordsman',
      startedAt: 1, startFloor: 1, maxFloor: 60, floorReached: 12, score: 48500, seed: 1,
      totalTicks: 1, runs: [{ moveX: 0, moveY: 0, ticks: 1 }], picks: [], build,
    } satisfies LocalTowerReplay;
    const old = { ...base, id: 'old', bossTreeRules: currentBossRules - 1 };
    const current = {
      ...base, id: 'current', floorReached: 8, score: 200, bossTreeRules: currentBossRules, gearEffectRules: 1,
    };
    const future = { ...current, id: 'future', characterId: 'hero-2', bossTreeRules: currentBossRules + 1, extra: 1 };
    for (const replay of [base, old, current, future]) saveLocalTowerReplay(storage, replay);
    expect(bestTowerRecordForCharacter(readLocalTowerReplays(storage), 'hero-1')?.floor).toBe(12);

    const write = vi.spyOn(storage, 'write');
    removeOutdatedTowerReplays(storage, currentBossRules);
    const remaining = readLocalTowerReplays(storage);
    expect(remaining.map(({ id }) => id).sort()).toEqual(['current', 'future']);
    expect(findLocalTowerReplay(storage, 'current')?.gearEffectRules).toBe(1);
    expect(storage.read(TOWER_REPLAY_STORAGE_KEY)).toContain('"extra":1');
    expect(bestTowerRecordForCharacter(remaining, 'hero-1')?.floor).toBe(8);
    removeOutdatedTowerReplays(storage, currentBossRules);
    expect(write).toHaveBeenCalledTimes(1);
  });
});
