import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBrowserStorage } from '@web/adapters/storage';
import {
  TOWER_REPLAY_STORAGE_KEY, TOWER_SPEED_STORAGE_KEY, bestTowerRecordForCharacter, nextTowerSpeed,
  type LocalTowerReplay,
} from '@game/stages';
import {
  findLocalTowerReplay, readLocalTowerReplays, readTowerSpeed, removeOutdatedTowerReplays, saveLocalTowerReplay,
  writeTowerSpeed,
} from '@web/adapters/storage/tower';

afterEach(() => sessionStorage.clear());

describe('無盡塔本機儲存', () => {
  it('讀取失敗時回傳預設值，清理不覆寫損壞資料，寫入失敗時回報錯誤', () => {
    const storage = createBrowserStorage(() => null);
    expect(readTowerSpeed(storage)).toBe(1);
    expect(readLocalTowerReplays(storage)).toEqual([]);
    expect(() => writeTowerSpeed(storage, 2)).toThrow();
    const local = createBrowserStorage(() => sessionStorage);
    local.write(TOWER_REPLAY_STORAGE_KEY, '{');
    removeOutdatedTowerReplays(local, 16);
    expect(local.read(TOWER_REPLAY_STORAGE_KEY)).toBe('{');
    local.write(TOWER_REPLAY_STORAGE_KEY, '[{}]');
    removeOutdatedTowerReplays(local, 16);
    expect(local.read(TOWER_REPLAY_STORAGE_KEY)).toBeNull();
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

  it('本機重播紀錄 儲存（AD-8：零網路請求）', () => {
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
      runs: [{ moveX: 1, moveY: 0, ticks: 2 }, { moveX: 0, moveY: -1, ticks: 1 }],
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
