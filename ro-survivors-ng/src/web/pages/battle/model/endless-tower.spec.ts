import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import {
  ACCOUNT_STASH_STORAGE_KEY, normalizeAccountStash, ACHIEVEMENT_STORAGE_KEY, normalizeAchievements,
  type AchievementProgress,
} from '@game/inventory';
import { CHARACTER_STORAGE_KEY, DEFAULT_CHARACTER_LOOK, createCharacter, initialStats } from '@game/characters';
import {
  DEFAULT_DIFFICULTY, TOWER_BLOCKS, appendReplayInput, createTowerProgress, readTowerProgress,
  sampleReplayInputAtTick, towerFloorSpec, towerPointReward, type TowerReplayInputRun, battleRewards,
  type BattleInitConfig, RunMode, createBattleSimulator,
} from '@game/stages';
import { readProgressValue } from '@web/adapters/save-game';
import { RunProgress } from '@web/adapters/run-progress';
import { createBrowserStorage, LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { battleConfig } from './battle-entry';

/** 以固定種子重現塔樓的亂數序列。 */
function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** 建立無盡塔測試用的騎士。 */
function createKnight(overrides: Partial<ReturnType<typeof createCharacter>> = {}) {
  const base = createCharacter(
    { name: 'TowerKnight', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'tower-hero-1', createdAt: 1, characters: [] },
  );
  return {
    ...base,
    promotion: 'knight' as const,
    level: 60,
    jobLevel: 50,
    stats: { str: 99, agi: 40, vit: 60, int: 10, dex: 40, luk: 20 },
    mvpsDefeated: TOWER_BLOCKS.map((b) => b.mvpId),
    ...overrides,
  };
}

afterEach(() => sessionStorage.clear());

describe('E17 無盡之塔戰鬥模擬與結算整合', () => {
  it('重播讀取舊角色的入場資格時不寫回角色與倉庫', () => {
    const storage = createBrowserStorage(() => sessionStorage);
    const knight = createKnight({ legacyStageGearAccess: undefined });
    storage.write(CHARACTER_STORAGE_KEY, JSON.stringify([knight]));
    const before = { ...sessionStorage };
    const replay = battleConfig(storage, [knight], knight, 'endless', DEFAULT_DIFFICULTY, false, false, 1, RunMode.Replay);
    expect(replay?.towerStartFloor).toBe(1);
    expect({ ...sessionStorage }).toEqual(before);
  });

  it('一轉角色不得進塔；二轉角色依擊敗 MVP 解鎖上限且塔內停用累積升級（banking）', () => {
    const storage = createBrowserStorage(() => sessionStorage);
    const novice = createKnight({ id: 'first-job', promotion: undefined, job: 'swordsman' });
    const knight = createKnight();
    storage.write(CHARACTER_STORAGE_KEY, JSON.stringify([novice, knight]));
    storage.write(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify({ kafra: 0 }));

    expect(battleConfig(storage, [novice], novice, 'endless', DEFAULT_DIFFICULTY, false, false, 1)).toBeNull();

    const cfg = battleConfig(
      storage,
      [knight],
      knight,
      'endless',
      { ...DEFAULT_DIFFICULTY, bank: 1 },
      false,
      false,
      15,
    );
    expect(cfg).not.toBeNull();
    expect(cfg!.towerStartFloor).toBe(15);
    expect(cfg!.towerMaxFloor).toBe(60);
    expect(cfg!.towerFloorsMode).toBe(true);

    const sim = createBattleSimulator();
    const state = sim.init({ ...cfg!, rng: createSeededRng(100) });
    // 原作 get banking(){return this.difficulty.bank===1&&!this.isStory&&!this.endless}
    expect(state.player.bankMode).toBe(false);
    expect(state.endless?.floor).toBe(15);
    expect(state.endless?.floorsNext).toBe(15);
    expect(state.endless?.themeId).toBe('sewer');
  });

  it('未指定樓層時為一般無盡（波次）模式，floorsNext 為 null', () => {
    const knight = createKnight();
    const storage = createBrowserStorage(() => sessionStorage);
    storage.write(CHARACTER_STORAGE_KEY, JSON.stringify([knight]));
    storage.write(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify({ kafra: 0 }));
    const cfg = battleConfig(storage, [knight], knight, 'endless', DEFAULT_DIFFICULTY, false, false, undefined);
    expect(cfg!.towerFloorsMode).toBe(false);
    const sim = createBattleSimulator();
    const state = sim.init({ ...cfg!, rng: createSeededRng(101) });
    expect(state.endless?.floorsNext).toBeNull();
  });

  it('塔內 20 項永久強化套用至角色戰鬥屬性', () => {
    const knight = createKnight();
    const baseCfg: BattleInitConfig = {
      character: knight,
      stash: normalizeAccountStash({}),
      stageId: 'endless',
      difficulty: DEFAULT_DIFFICULTY,
      towerStartFloor: 1,
      towerMaxFloor: 60,
      towerProgress: createTowerProgress(),
      rng: createSeededRng(7),
    };
    const simBase = createBattleSimulator();
    const s0 = simBase.init(baseCfg);

    const simUp = createBattleSimulator();
    const s1 = simUp.init({
      ...baseCfg,
      towerProgress: { ...createTowerProgress(), earned: 100, ups: { damage: 4, hp: 5, crit: 5 } },
    });

    expect(s1.player.stats.damageMult).toBeCloseTo(s0.player.stats.damageMult * 1.2, 5);
    expect(s1.player.stats.maxHp).toBeGreaterThan(s0.player.stats.maxHp);
    expect(s1.player.stats.critChance).toBeCloseTo(s0.player.stats.critChance + 0.05, 5);
  });

  it('樓層推進與跨區切換 6 主題：第 10 層 MVP 通關後進入第 11 層並發出 sewer 主題切換事件', () => {
    const sword = {
      uid: 'tower-blade',
      itemId: 1104,
      quality: 4,
      refine: 10,
      tier: 3,
      ilvl: 60,
      affixes: [{ stat: 'str', value: 80 }],
      cards: [],
    };
    const knight = createKnight({
      stats: { str: 999, agi: 99, vit: 200, int: 10, dex: 99, luk: 99 },
      equipped: { weapon: 'tower-blade' },
    });
    const sim = createBattleSimulator();
    sim.init({
      character: knight,
      stash: normalizeAccountStash({ inventory: [sword] }),
      stageId: 'endless',
      difficulty: DEFAULT_DIFFICULTY,
      towerStartFloor: 10,
      towerMaxFloor: 60,
      towerProgress: {
        ...createTowerProgress(),
        earned: 9999,
        ups: { damage: 999, boss: 999, crit: 99, critDmg: 200, haste: 100, hp: 100, guard: 40 },
        skills: ['bash', 'magnum_break'],
      },
      rng: createSeededRng(2026),
    });

    // 驗證 6 主題對應樓層 1 / 11 / 21 / 31 / 41 / 51
    expect([1, 11, 21, 31, 41, 51].map((f) => towerFloorSpec(f)?.themeId)).toEqual([
      'prontera', 'sewer', 'sunken', 'byalan', 'payon', 'payon_cave',
    ]);

    const initialEvents = sim.drainEvents();
    expect(initialEvents.some((e) => e.type === 'tower_theme' && e.themeId === 'prontera')).toBe(true);

    // 跑過 4 秒 intro + 1.5 秒頭目生成，並朝頭目靠近擊殺以通過第 10 層
    let themeSwitchedToSewer = false;
    let clearedFloor10 = false;
    for (let i = 0; i < 1200; i++) {
      const cur = sim.getState();
      const target = cur.monsters[0];
      const dx = target ? Math.sign(target.x - cur.player.x) : 0;
      const dy = target ? Math.sign(target.y - cur.player.y) : 0;
      const st = sim.step(50, { moveX: dx, moveY: dy });
      const evs = sim.drainEvents();
      if (evs.some((e) => e.type === 'tower_floor_clear' && e.floor === 10 && e.points === towerPointReward(10))) {
        clearedFloor10 = true;
      }
      if (evs.some((e) => e.type === 'tower_theme' && e.block === 1 && e.themeId === 'sewer')) {
        themeSwitchedToSewer = true;
      }
      if (st.phase === 'picker') {
        sim.choosePickerOption(0);
        const afterPickEvents = sim.drainEvents();
        if (afterPickEvents.some((e) => e.type === 'tower_theme' && e.block === 1 && e.themeId === 'sewer')) {
          themeSwitchedToSewer = true;
        }
        break;
      }
    }

    expect(clearedFloor10).toBe(true);
    expect(themeSwitchedToSewer).toBe(true);
    expect(sim.getState().endless?.floor).toBe(11);
    expect(sim.getState().endless?.themeId).toBe('sewer');
  });

  it('通過第 50 層寫回最佳樓層並解鎖 Blood Savage 染料（dyeId 32）', () => {
    const storage = createBrowserStorage(() => sessionStorage);
    const knight = createKnight();
    storage.write(CHARACTER_STORAGE_KEY, JSON.stringify([knight]));
    storage.write(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify({ kafra: 0 }));

    TestBed.configureTestingModule({
      providers: [{ provide: LOCAL_STORAGE_PORT, useValue: storage }],
    });
    const runs = TestBed.inject(RunProgress);

    const summary = {
      victory: true,
      outcome: 'victory' as const,
      aborted: false,
      stageId: 'endless',
      elapsedMs: 65000,
      levelReached: 5,
      kills: 200,
      bossKills: 1,
      bestCombo: 45,
      baseExpGained: 0,
      jobExpGained: 0,
      zenyEarned: 0,
      kafraEarned: 0,
      mvpsDefeated: [],
      lootGear: [],
      lootCards: [],
      lootEggs: [],
      lootJewels: [],
      runBalls: [],
      killsByMonster: {},
      damageBySkill: [],
      endless: {
        startFloor: 50,
        highestClearedFloor: 50,
        floorsNext: 50,
        clearedFloors: 1,
        score: 99999,
        pointsEarned: towerPointReward(50),
        bestCombo: 45,
        bloodSavageUnlocked: true,
      },
    };

    runs.settle(knight.id, battleRewards(summary), true);

    const savedRoster = JSON.parse(storage.read(CHARACTER_STORAGE_KEY) ?? '[]') as Record<string, unknown>[];
    const tower = readTowerProgress(savedRoster[0]?.['endless']);
    expect(tower?.best).toBe(50);
    expect(tower?.reached).toBe(51);
    expect(tower?.earned).toBe(towerPointReward(50));

    const achievements = normalizeAchievements(
      readProgressValue(storage, ACHIEVEMENT_STORAGE_KEY) as Partial<AchievementProgress> | undefined,
    );
    expect(achievements.dyes).toContain('Blood Savage');
  });

  it.each([30, 60])('本機決定性重播（%i Hz）：相同種子與 RLE 輸入得到完全一致的座標、血量與分數', (rate) => {
    const knight = createKnight();
    const seed = 987654321;
    const baseCfg: BattleInitConfig = {
      character: knight,
      stash: normalizeAccountStash({}),
      stageId: 'endless',
      difficulty: DEFAULT_DIFFICULTY,
      towerStartFloor: 1,
      towerMaxFloor: 60,
      towerProgress: createTowerProgress(),
    };

    const totalTicks = rate * 6;
    const stepMs = 1000 / rate;

    // 1. 錄製 6 秒
    const live = createBattleSimulator();
    live.init({ ...baseCfg, rng: createSeededRng(seed) });
    const runs: TowerReplayInputRun[] = [];
    for (let tick = 0; tick < totalTicks; tick++) {
      const mx = tick < rate * 2 ? 1 : tick < rate * 4 ? 0 : -1;
      const my = tick < rate * 3 ? 1 : -1;
      appendReplayInput(runs, mx, my);
      const st = live.step(stepMs, { moveX: mx, moveY: my });
      if (st.phase === 'picker') live.choosePickerOption(0);
    }
    const liveEnd = live.getState();

    // 2. 以相同固定步長重播 6 秒
    const replay = createBattleSimulator();
    replay.init({ ...baseCfg, rng: createSeededRng(seed) });
    for (let tick = 0; tick < totalTicks; tick++) {
      const input = sampleReplayInputAtTick(runs, tick);
      const st = replay.step(stepMs, input);
      if (st.phase === 'picker') replay.choosePickerOption(0);
    }
    const replayEnd = replay.getState();

    expect(replayEnd.player.x).toBe(liveEnd.player.x);
    expect(replayEnd.player.y).toBe(liveEnd.player.y);
    expect(replayEnd.player.hp).toBe(liveEnd.player.hp);
    expect(replayEnd.wave.kills).toBe(liveEnd.wave.kills);
    expect(replayEnd.endless?.score).toBe(liveEnd.endless?.score);
  });
});
