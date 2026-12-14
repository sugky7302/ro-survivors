import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { ACCOUNT_STASH_STORAGE_KEY, normalizeAccountStash, PET_EGG_DROP_CHANCE } from '@game/inventory';
import { readAccountStash } from '@web/adapters/account-stash';
import { CHARACTER_STORAGE_KEY, createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@game/characters';
import {
  applyEasyPreset, calculateFinalDropMult, DEFAULT_DIFFICULTY, createBattleSimulator, type BattleInitConfig,
  rollMonsterDeathDrops, updatePickups, createRuntimeMonster, type RuntimeMonster,
} from '@game/stages';
import { JEWEL_EASY_MODE_DROP_CHANCE, JEWEL_FIXED_STATS, parseJewelKey } from '@game/items';
import { decodeRunSnapshot, encodeRunSnapshot, type RunSnapshotV1 } from '@game';
import { RunProgress } from '@web/adapters/run-progress';
import { createBrowserStorage, LOCAL_STORAGE_PORT, type StoragePort } from '@web/adapters/storage';

const CENTER = 1200;
const IDLE = { moveX: 0, moveY: 0 };

/** 提供固定角色與倉庫，讓各案例只覆寫要驗證的戰鬥設定。 */
function makeConfig(overrides: Partial<BattleInitConfig> = {}): BattleInitConfig {
  return {
    character: createCharacter(
      { name: 'Wave46', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
      { id: 'w46', createdAt: 1, characters: [] },
    ),
    stash: normalizeAccountStash({}),
    stageId: 'geffen',
    difficulty: DEFAULT_DIFFICULTY,
    mapBounds: { width: 2400, height: 2400, spawnX: CENTER, spawnY: CENTER },
    rng: () => 0.4,
    ...overrides,
  };
}

/** 依階級建立首領，讓掉落與獎勵測試共用相同的初始條件。 */
function makeBossMonster(tier: 'mini' | 'mvp', id = 100): RuntimeMonster {
  const defId = tier === 'mvp' ? 'kobold_leader' : 'gef_argiope';
  const mob = createRuntimeMonster({
    id,
    defId,
    x: CENTER + 80,
    y: CENTER,
    elapsedSec: 300,
    difficulty: DEFAULT_DIFFICULTY,
    stageTier: 3,
    gemExpMult: 1,
    elite: false,
  });
  if (!mob) throw new Error(`Missing monster def: ${defId}`);
  mob.hp = 0;
  mob.dead = true;
  return mob;
}

afterEach(() => {
  sessionStorage.clear();
  TestBed.resetTestingModule();
});

describe('Wave 46 (1) Tier 3 頭目綠寶石掉落、拾取吸附、音效與結算', () => {
  it('Tier 3 關卡的小頭目與 MVP 100% 掉落綠寶石（簡易模式為 Kl = 0.33），Tier 1 不掉', () => {
    let nextId = 1;
    const baseInput = {
      stageTier: 3 as const,
      difficulty: DEFAULT_DIFFICULTY,
      isStory: false,
      isSeason: false,
      elapsedSec: 300,
      lastMeatAtSec: 295,
      playerHp: 500,
      playerMaxHp: 500,
      discovery: 0,
      extraGemChance: 0,
      potionDropMult: 1,
      zenyMult: 1,
      nextPickupId: () => nextId++,
    };

    // Tier 3 一般模式：mini 必定掉綠寶石且品質 >= 1（Uncommon）
    const miniDrops = rollMonsterDeathDrops({
      ...baseInput,
      monster: makeBossMonster('mini'),
      rng: () => 0.99,
    });
    const miniJewel = miniDrops.pickups.find((p) => p.kind === 'jewel');
    expect(miniJewel).toBeDefined();
    expect(miniJewel?.jewelKey).toBeTruthy();
    const parsedMini = parseJewelKey(miniJewel!.jewelKey!);
    expect(parsedMini?.color).toBe('g');
    expect(JEWEL_FIXED_STATS.g).toContain(parsedMini?.what);
    expect(parsedMini?.quality).toBeGreaterThanOrEqual(1);
    expect(miniJewel?.quality).toBe(parsedMini?.quality);

    // Tier 3 一般模式：mvp 必定掉綠寶石且品質 >= 2（Rare）
    const mvpDrops = rollMonsterDeathDrops({
      ...baseInput,
      monster: makeBossMonster('mvp'),
      rng: () => 0.01,
    });
    const mvpJewel = mvpDrops.pickups.find((p) => p.kind === 'jewel');
    expect(mvpJewel).toBeDefined();
    const parsedMvp = parseJewelKey(mvpJewel!.jewelKey!);
    expect(parsedMvp?.color).toBe('g');
    expect(JEWEL_FIXED_STATS.g).toContain(parsedMvp?.what);
    expect(parsedMvp?.quality).toBeGreaterThanOrEqual(2);

    // Tier 3 簡易模式：套用 JEWEL_EASY_MODE_DROP_CHANCE (0.33)
    const easyDifficulty = applyEasyPreset({ ...DEFAULT_DIFFICULTY, easy: 1 });
    const easyMiss = rollMonsterDeathDrops({
      ...baseInput,
      monster: makeBossMonster('mvp'),
      difficulty: easyDifficulty,
      rng: () => JEWEL_EASY_MODE_DROP_CHANCE + 0.05,
    });
    expect(easyMiss.pickups.some((p) => p.kind === 'jewel')).toBe(false);

    const easyHit = rollMonsterDeathDrops({
      ...baseInput,
      monster: makeBossMonster('mvp'),
      difficulty: easyDifficulty,
      rng: () => JEWEL_EASY_MODE_DROP_CHANCE - 0.05,
    });
    const easyJewel = easyHit.pickups.find((p) => p.kind === 'jewel');
    expect(easyJewel).toBeDefined();
    expect(parseJewelKey(easyJewel!.jewelKey!)?.color).toBe('g');

    // Tier 1 關卡（Prontera）：頭目不掉寶石
    const t1Drops = rollMonsterDeathDrops({
      ...baseInput,
      monster: makeBossMonster('mvp'),
      stageTier: 1,
      rng: () => 0.01,
    });
    expect(t1Drops.pickups.some((p) => p.kind === 'jewel')).toBe(false);
  });

  it('綠寶石依 kM = 3.5 倍半徑吸附、收集後發出 bs_refinesuccess 音效並進入 lootJewels 與倉庫結算', () => {
    // 1. 吸附距離測試：pickupRadius = 60 -> 寶石吸附半徑 = 60 * 3.5 = 210
    const pickups = [
      {
        id: 1,
        kind: 'jewel' as const,
        x: CENTER + 180,
        y: CENTER,
        value: 1,
        quality: 2,
        jewelKey: 'g.str.2',
        magnetizing: false,
        vacuum: false,
        dead: false,
      },
    ];
    updatePickups(pickups, {
      dtSec: 0.05,
      playerX: CENTER,
      playerY: CENTER,
      pickupRadius: 60,
      canAffordChest: false,
      canOpenChestNow: false,
      onCollectPickup: () => undefined,
      onTryOpenChest: () => false,
    });
    expect(pickups[0]!.magnetizing).toBe(true);
    expect(pickups[0]!.x).toBeLessThan(CENTER + 180);

    // 2. 模擬器收集寶石：記入 lootJewels 並發出 bs_refinesuccess 音效
    const cfg = makeConfig({ stageId: 'geffen' });
    const sim = createBattleSimulator();
    sim.init(cfg);
    sim.fromSnapshot(
      {
        ...sim.toSnapshot(0),
        expNext: 1_000_000,
        pickups: [{ kind: 'drop', x: CENTER + 5, y: CENTER, value: 2, quality: 2, jewel: 'g.str.2' }],
      },
      cfg,
    );
    sim.drainEvents();
    sim.step(50, IDLE);

    const events = sim.drainEvents();
    expect(events.some((e) => e.type === 'sfx' && e.sound === 'bs_refinesuccess')).toBe(true);

    const summary = sim.abort();
    expect(summary.lootJewels).toEqual(['g.str.2']);

    // 3. 透過 RunProgress.settle 寫入帳號倉庫的 stash.jewels
    const storage = createBrowserStorage(() => sessionStorage);
    storage.write(CHARACTER_STORAGE_KEY, JSON.stringify([cfg.character]));
    storage.write(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify({ kafra: 0, jewels: {} }));
    TestBed.configureTestingModule({
      providers: [{ provide: LOCAL_STORAGE_PORT, useValue: storage }],
    });
    const runs = TestBed.inject(RunProgress);
    runs.settle(cfg.character.id, {
      settleId: 'run-jewel-1',
      stage: 'geffen',
      win: true,
      level: summary.levelReached,
      time: summary.elapsedMs / 1000,
      kills: summary.kills,
      baseExp: 100,
      jobExp: 50,
      mvps: [],
      gear: [],
      cards: [],
      eggs: [],
      jewels: summary.lootJewels,
      kafra: 10,
    });

    const savedStash = readAccountStash(storage, [cfg.character]);
    expect(savedStash.jewels?.['g.str.2']).toBe(1);
  });
});

describe('Wave 46 (2) E5/E16 中斷快照完整恢復與結算冪等性', () => {
  it('快照編碼/解碼並恢復後完整保留位置、HP、技能與升級、6 格局內道具與 Deity、波次、頭目、地上掉落、連擊與倒數', () => {
    const cfg = makeConfig({ stageId: 'geffen', rng: () => 0.35 });
    const sim = createBattleSimulator();
    sim.init(cfg);

    // 構造完整對戰進行中狀態（移動、受傷、技能與升級、6 格道具 + Lv 20 Skill Deity、狂暴頭目、地上綠寶石/經驗球、連擊、倒數）
    const seededSnap: RunSnapshotV1 = {
      ...sim.toSnapshot(0),
      time: 312.5,
      kills: 148,
      level: 20,
      exp: 120,
      expNext: 9999,
      hp: 315,
      nextBoss: 2,
      mvpUntil: 590,
      lootUntil: 325,
      combo: { count: 42, tier: 2, timerMs: 3200, best: 55 },
      player: { x: 1412, y: 1088 },
      weapons: [
        {
          id: 'atk_sword',
          history: [
            { aspect: 'dmg', amount: 0.25, label: '+25% DMG' },
            { aspect: 'count', amount: 1, label: '+1' },
          ],
        },
        {
          id: 'bash',
          history: [
            { aspect: 'dmg', amount: 0.3, label: '+30% DMG' },
            { aspect: 'count', amount: 1, label: '+1' },
          ],
        },
      ],
      slots: ['atk_sword', 'bash'],
      runItems: [
        ['potion', { item: 'white_potion', vals: [15, 25], quality: 1 }],
        ['elixir', { item: 'awakening', vals: [12], quality: 2 }],
        ['blessing', { item: 'blessing', vals: [8], quality: 1 }],
        ['dish', { item: 'str_dish', vals: [10], quality: 0 }],
        ['deity', { item: 'odin_relic', vals: [18], quality: 3 }],
        ['skill', { item: 'bash', vals: [1], quality: 2 }],
      ],
      bosses: [
        { id: 'gef_argiope', x: 1620, y: 1120, hp: 2450, maxHp: 5000, enraged: true },
      ],
      pickups: [
        { kind: 'drop', x: 1550, y: 1100, value: 2, quality: 3, jewel: 'g.dex.3' },
        { kind: 'gem', x: 1300, y: 1050, value: 35 },
      ],
    };

    // 先還原至 sim，推進一步，再經 encodeRunSnapshot -> decodeRunSnapshot 還原到 sim2 驗證往返保真
    sim.fromSnapshot(seededSnap, cfg);
    sim.step(50, { moveX: 1, moveY: 0 });
    const beforeState = sim.getState();
    const rawJson = encodeRunSnapshot(sim.toSnapshot(0));
    const decoded = decodeRunSnapshot(rawJson);
    expect(decoded).not.toBeNull();

    const sim2 = createBattleSimulator();
    sim2.init(cfg);
    sim2.fromSnapshot(decoded!, cfg);
    const afterState = sim2.getState();

    // 位置與 HP
    expect(afterState.player.x).toBeCloseTo(beforeState.player.x, 3);
    expect(afterState.player.y).toBeCloseTo(beforeState.player.y, 3);
    expect(afterState.player.hp).toBeCloseTo(beforeState.player.hp, 1);

    // 技能與等級、修飾
    expect(afterState.player.skills.map((s) => ({ id: s.id, level: s.level, mods: s.mods })))
      .toEqual(beforeState.player.skills.map((s) => ({ id: s.id, level: s.level, mods: s.mods })));

    // 局內 6 格道具（含 skill Deity 格）
    expect(afterState.player.runItemSlots).toEqual(beforeState.player.runItemSlots);
    expect(afterState.player.runItemSlots['skill']?.item).toBe('bash');
    expect(Object.keys(afterState.player.runItemSlots)).toHaveLength(6);

    // 波次與時間、倒數
    expect(afterState.wave.waveIndex).toBe(beforeState.wave.waveIndex);
    expect(afterState.wave.nextBossIndex).toBe(beforeState.wave.nextBossIndex);
    expect(afterState.wave.mvpEnrageAtMs).toBe(beforeState.wave.mvpEnrageAtMs);
    expect(afterState.wave.lootUntilMs).toBe(beforeState.wave.lootUntilMs);
    expect(afterState.wave.mvpEnrageAtMs).toBe(590_000);
    expect(afterState.wave.lootUntilMs).toBe(325_000);

    // 頭目（位置、血量、狂暴旗標）
    const bossBefore = beforeState.monsters.find((m) => m.tier === 'mini');
    const bossAfter = afterState.monsters.find((m) => m.tier === 'mini');
    expect(bossBefore).toBeDefined();
    expect(bossAfter).toBeDefined();
    expect(bossAfter!.x).toBeCloseTo(bossBefore!.x, 3);
    expect(bossAfter!.y).toBeCloseTo(bossBefore!.y, 3);
    expect(bossAfter!.hp).toBeCloseTo(bossBefore!.hp, 1);
    expect(bossAfter!.enraged).toBe(true);

    // 地上掉落（含綠寶石與經驗球）
    expect(
      afterState.pickups.map((p) => ({
        kind: p.kind,
        x: Math.round(p.x),
        y: Math.round(p.y),
        jk: p.jewelKey,
        q: p.quality,
      })),
    ).toEqual(
      beforeState.pickups.map((p) => ({
        kind: p.kind,
        x: Math.round(p.x),
        y: Math.round(p.y),
        jk: p.jewelKey,
        q: p.quality,
      })),
    );

    // 連擊狀態
    expect(afterState.combo).toEqual(beforeState.combo);
    expect(afterState.combo.count).toBe(42);
    expect(afterState.combo.best).toBe(55);
  });

  it('RunProgress.settle 具備冪等性：相同 settleId 重複呼叫不重複發獎，寫入失敗後重試仍只發一次', () => {
    const hero = createCharacter(
      { name: 'IdemHero', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
      { id: 'idem1', createdAt: 1, characters: [] },
    );

    const backing = new Map<string, string>();
    backing.set(CHARACTER_STORAGE_KEY, JSON.stringify([hero]));
    backing.set(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify({ kafra: 100, inventory: [], cards: {}, jewels: {} }));

    let failNextWrite = true;
    const flakyStorage: StoragePort = {
      read: (k) => backing.get(k) ?? null,
      write: (k, v) => {
        if (failNextWrite) {
          failNextWrite = false;
          throw new Error('QuotaExceededError');
        }
        backing.set(k, v);
      },
      remove: (k) => { backing.delete(k); },
      keys: () => [...backing.keys()],
    };

    TestBed.configureTestingModule({
      providers: [{ provide: LOCAL_STORAGE_PORT, useValue: flakyStorage }],
    });
    const runs = TestBed.inject(RunProgress);

    const reward = {
      settleId: 'run-idem-42',
      stage: 'geffen',
      win: true,
      level: 10,
      time: 300,
      kills: 80,
      baseExp: 250,
      jobExp: 120,
      mvps: [],
      gear: [{ uid: 'g-1', itemId: 1104, cards: [null], quality: 2, tier: 3 }],
      cards: [4001],
      eggs: [],
      jewels: ['g.str.2'],
      kafra: 50,
    };

    // 第一次寫入拋錯：不應標記為已結算，且資料不應被污染
    expect(() => runs.settle(hero.id, reward)).toThrow();

    // 重試第二次：寫入成功，發放獎勵一次
    runs.settle(hero.id, reward);
    const rosterAfterFirst = backing.get(CHARACTER_STORAGE_KEY);

    // 再次以相同 settleId 呼叫（例如重試或雙擊）：應直接忽略，不重複發獎
    runs.settle(hero.id, reward);

    const stash = readAccountStash(flakyStorage, [hero]);
    expect(stash.kafra).toBe(150); // 100 + 50，只加一次
    expect(stash.inventory.filter((g) => g.itemId === 1104)).toHaveLength(1);
    expect(stash.cards[4001]).toBe(1);
    expect(stash.jewels?.['g.str.2']).toBe(1);
    expect(backing.get(CHARACTER_STORAGE_KEY)).toBe(rosterAfterFirst);
    const savedHero = (JSON.parse(rosterAfterFirst!) as { level: number; exp: number; jobLevel: number; jobExp: number }[])[0]!;
    expect(savedHero.level > 1 || savedHero.exp > 0).toBe(true);
    expect(savedHero.jobLevel > 1 || savedHero.jobExp > 0).toBe(true);
  });
});

describe('Wave 46 (4) 寵物蛋掉率與條件（main @634964 / PET_EGG_DROP_CHANCE / noEgg）', () => {
  /** 依怪物定義建立寵物蛋掉落測試所需的狀態。 */
  function makeMob(defId: string, id = 200): RuntimeMonster {
    const mob = createRuntimeMonster({
      id,
      defId,
      x: CENTER + 40,
      y: CENTER,
      elapsedSec: 60,
      difficulty: DEFAULT_DIFFICULTY,
      stageTier: 1,
      gemExpMult: 1,
      elite: false,
    });
    if (!mob) throw new Error(`Missing monster def: ${defId}`);
    mob.hp = 0;
    mob.dead = true;
    return mob;
  }

  it('小怪 0.001、頭目 0.01 並乘上 calculateFinalDropMult(difficulty)，完整對齊 un(!!boss) * c', () => {
    expect(PET_EGG_DROP_CHANCE).toEqual({ mob: 0.001, boss: 0.01 });
    let nextId = 1;
    const base = {
      stageTier: 1 as const,
      difficulty: DEFAULT_DIFFICULTY,
      isStory: false,
      isSeason: false,
      elapsedSec: 60,
      lastMeatAtSec: 60,
      playerHp: 500,
      playerMaxHp: 500,
      discovery: 0,
      extraGemChance: 0,
      potionDropMult: 1,
      zenyMult: 1,
      nextPickupId: () => nextId++,
    };

    // 一般怪物 poring：0.0011 不掉（舊版 0.0015 會誤掉），0.0009 掉蛋 9001
    const mobMiss = rollMonsterDeathDrops({ ...base, monster: makeMob('poring'), rng: () => 0.0011 });
    expect(mobMiss.pickups.some((p) => p.kind === 'egg')).toBe(false);

    const noEggMob = new Set<string>();
    const mobHit = rollMonsterDeathDrops({ ...base, monster: makeMob('poring'), noEgg: noEggMob, rng: () => 0.0009 });
    expect(mobHit.pickups.find((p) => p.kind === 'egg')?.itemId).toBe(9001);
    expect(noEggMob.has('poring')).toBe(true);

    // 同局第二次擊殺 poring：noEgg 阻擋重複掉落
    const mobDup = rollMonsterDeathDrops({ ...base, monster: makeMob('poring'), noEgg: noEggMob, rng: () => 0.0001 });
    expect(mobDup.pickups.some((p) => p.kind === 'egg')).toBe(false);

    // 頭目 moonlight：0.015 不掉（舊版 0.04 會誤掉），0.009 掉蛋 9112
    const bossMiss = rollMonsterDeathDrops({ ...base, monster: makeMob('moonlight'), rng: () => 0.015 });
    expect(bossMiss.pickups.some((p) => p.kind === 'egg')).toBe(false);

    const bossHit = rollMonsterDeathDrops({ ...base, monster: makeMob('moonlight'), rng: () => 0.009 });
    expect(bossHit.pickups.find((p) => p.kind === 'egg')?.itemId).toBe(9112);

    // 原作 1.2.0：三種倍速共用 1% 的頭目寵物蛋掉落門檻。
    for (const pace of [1, 2, 3] as const) {
      const difficulty = { ...DEFAULT_DIFFICULTY, pace };
      expect(calculateFinalDropMult(difficulty)).toBe(1);
      expect(
        rollMonsterDeathDrops({ ...base, difficulty, monster: makeMob('moonlight'), rng: () => 0.009 })
          .pickups.find((p) => p.kind === 'egg')?.itemId,
      ).toBe(9112);
      expect(
        rollMonsterDeathDrops({ ...base, difficulty, monster: makeMob('moonlight'), rng: () => 0.015 })
          .pickups.some((p) => p.kind === 'egg'),
      ).toBe(false);
    }
  });

  it('套用寵物蛋排除條件，並保留元宵節蛇王的 1% 例外', () => {
    let nextId = 1;
    const base = {
      stageTier: 1 as const,
      difficulty: DEFAULT_DIFFICULTY,
      isStory: false,
      isSeason: false,
      elapsedSec: 60,
      lastMeatAtSec: 60,
      playerHp: 500,
      playerMaxHp: 500,
      discovery: 0,
      extraGemChance: 0,
      potionDropMult: 1,
      zenyMult: 1,
      rng: () => 0.0001,
      nextPickupId: () => nextId++,
    };

    // 進化寵 mastering (from: 'poring') 不掉蛋
    expect(rollMonsterDeathDrops({ ...base, monster: makeMob('mastering') }).pickups.some((p) => p.kind === 'egg')).toBe(false);
    // 隱藏寵 dark_snake_lord (secret: true) 不掉蛋
    expect(rollMonsterDeathDrops({ ...base, monster: makeMob('dark_snake_lord') }).pickups.some((p) => p.kind === 'egg')).toBe(false);
    // 劇情關卡 (isStory)、競技場 (isArena)、同組仍有存活頭目 (hasAliveGroupSibling)、季節關卡 (isSeason) 皆不掉蛋
    expect(rollMonsterDeathDrops({ ...base, isStory: true, monster: makeMob('poring') }).pickups.some((p) => p.kind === 'egg')).toBe(false);
    expect(rollMonsterDeathDrops({ ...base, isArena: true, monster: makeMob('poring') }).pickups.some((p) => p.kind === 'egg')).toBe(false);
    expect(rollMonsterDeathDrops({ ...base, hasAliveGroupSibling: true, monster: makeMob('moonlight') }).pickups.some((p) => p.kind === 'egg')).toBe(false);
    expect(rollMonsterDeathDrops({ ...base, isSeason: true, monster: makeMob('poring') }).pickups.some((p) => p.kind === 'egg')).toBe(false);
    expect(rollMonsterDeathDrops({ ...base, stageId: 'louyang', isSeason: true, monster: makeMob('dark_snake_lord') })
      .pickups.find((p) => p.kind === 'egg')?.itemId).toBe(9148);
    const snake = { ...base, stageId: 'louyang', isSeason: true, monster: makeMob('dark_snake_lord') };
    expect(rollMonsterDeathDrops({ ...snake, rng: () => 0.01 }).pickups.some((p) => p.kind === 'egg')).toBe(false);
    expect(rollMonsterDeathDrops({ ...snake, noEgg: new Set(['dark_snake_lord']) }).pickups.some((p) => p.kind === 'egg')).toBe(false);
  });

  it.each([
    ['dancing_dragon', 0], ['live_peach_tree', 0], ['wanderer', 0], ['wooden_golem', 0],
    ['rice_cake_boy', 0], ['spring_rabbit', 0], ['bacsojin', 1], ['dark_snake_lord', 2],
  ] as const)('元宵節頭目 %s 直接掉落專屬卡與對應的碎片 %d', (id, ballIndex) => {
    const input = {
      monster: makeMob(id), stageId: 'louyang', difficulty: DEFAULT_DIFFICULTY,
      stageTier: 2 as const, isStory: false, isSeason: true, elapsedSec: 60, lastMeatAtSec: 60,
      playerHp: 500, playerMaxHp: 500, discovery: 0, extraGemChance: 0,
      potionDropMult: 1, zenyMult: 1, rng: () => 0, nextPickupId: () => 1,
    };
    const drops = rollMonsterDeathDrops(input).pickups;
    expect(drops.filter((pickup) => pickup.kind === 'ball').map((pickup) => pickup.ballIndex)).toEqual([ballIndex]);
    const cards: Record<string, number> = {
      live_peach_tree: 4217, wanderer: 4210, wooden_golem: 4259, spring_rabbit: 4227, bacsojin: 4372, dark_snake_lord: 4330,
    };
    expect(drops.find(pickup => pickup.kind === 'card')?.itemId).toBe(cards[id]);
    if (id === 'rice_cake_boy' || id === 'spring_rabbit') {
      const firstDefeat = rollMonsterDeathDrops({ ...input, hasAliveGroupSibling: true }).pickups;
      expect(firstDefeat.some((pickup) => pickup.kind === 'ball')).toBe(false);
    }
    expect(rollMonsterDeathDrops({ ...input, monster: makeMob('poring') }).pickups
      .some((pickup) => pickup.kind === 'ball')).toBe(false);
  });

  it('擊敗節慶頭目當下就記錄碎片色號，未拾取時可續玩或結算', () => {
    const config = makeConfig({ stageId: 'louyang', testInitialSkills: [{ id: 'bash', level: 8 }] });
    const sim = createBattleSimulator();
    sim.init(config);
    sim.spawnTestMonster({ defId: 'dancing_dragon', x: CENTER + 80, y: CENTER, hp: 1 });
    for (let step = 0; step < 50 && sim.getState().wave.kills === 0; step++) sim.step(50, IDLE);
    const snapshot = sim.toSnapshot(0);
    expect(snapshot.runBalls).toEqual([0]);
    expect(snapshot.pickups).toContainEqual(expect.objectContaining({ kind: 'ball', ball: 0, ref: 0 }));
    const restored = createBattleSimulator();
    restored.init(config);
    restored.fromSnapshot(snapshot, config);
    expect(restored.abort().runBalls).toEqual([0]);
  });

  it('BattleSimulator 依帳號已擁有寵物 (U_) 與快照 runEggs 初始化 noEgg，避免重複掉蛋', () => {
    // 帳號已擁有 poring，開場即加入 noEgg
    const ownedCfg = makeConfig({
      stageId: 'prontera',
      pets: { pets: { poring: { intimacy: 250, at: 1 } } },
      rng: () => 0.0001,
    });
    const simOwned = createBattleSimulator();
    simOwned.init(ownedCfg);
    simOwned.spawnTestMonster({ defId: 'poring', x: CENTER + 20, y: CENTER, hp: 1 });
    for (let i = 0; i < 40; i++) {
      simOwned.step(50, IDLE);
      if (simOwned.getState().wave.kills > 0) break;
    }
    expect(simOwned.getState().wave.kills).toBeGreaterThan(0);
    expect(simOwned.getState().pickups.some((p) => p.kind === 'egg')).toBe(false);
    expect(simOwned.abort().lootEggs).toEqual([]);

    // 帳號未擁有 poring，但快照已拾取過 runEggs: [9001]：恢復後加入 noEgg，不再重複掉落
    const resumeCfg = makeConfig({
      stageId: 'prontera',
      pets: { pets: {} },
      rng: () => 0.0001,
    });
    const simResumed = createBattleSimulator();
    simResumed.init(resumeCfg);
    simResumed.fromSnapshot({ ...simResumed.toSnapshot(0), expNext: 1_000_000, runEggs: [9001] }, resumeCfg);
    simResumed.spawnTestMonster({ defId: 'poring', x: CENTER + 20, y: CENTER, hp: 1 });
    for (let i = 0; i < 40; i++) {
      simResumed.step(50, IDLE);
      if (simResumed.getState().wave.kills > 0) break;
    }
    expect(simResumed.getState().wave.kills).toBeGreaterThan(0);
    expect(simResumed.getState().pickups.some((p) => p.kind === 'egg')).toBe(false);
    expect(simResumed.abort().lootEggs).toEqual([9001]);
  });
});
