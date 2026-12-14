import { describe, expect, it } from 'vitest';

import { type GearInstance, normalizeAccountStash } from '../inventory/account-stash';
import { DEFAULT_CHARACTER_LOOK, createCharacter } from '../characters/character.rules';
import { initialStats, jobExperienceToNext } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { ForgeQuality } from '../equipment/forge.constants';
import { rollForgePilot } from '../equipment/forge.rules';
import { decodeRunSnapshot, encodeRunSnapshot, isRunSnapshotV1 } from '../saves/run-session/snapshot-codec';

import { createBattleSimulator } from './battle-simulator';
import { runBattleSteps } from './battle-fixed-step';
import type { BattleEvent } from '../events/battle-event';
import type { BattleInitConfig } from './battle-init';
import type { BattlePickerChoice } from '../progression/picker-state';
import type { BattleSimulator } from './simulator';
import type { BattleState } from './battle-state';
import { resolveStageScript } from '../spawning/wave-spawner';

function createSeededRng(seed = 20261206): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createTestConfig(overrides: Partial<BattleInitConfig> = {}): BattleInitConfig {
  const sword: GearInstance = {
    uid: 'starter-sword',
    itemId: 1104,
    quality: 2,
    refine: 4,
    tier: 1,
    ilvl: 15,
    affixes: [{ stat: 'str', value: 12 }],
    cards: [null],
  };
  const stash = normalizeAccountStash({ inventory: [sword] });
  const base = createCharacter(
    { name: 'PronteraKnight', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'sim-hero-1', createdAt: 1, characters: [] },
  );
  const equippedChar = {
    ...base,
    stats: { str: 30, agi: 20, vit: 20, int: 5, dex: 15, luk: 10 },
    equipped: { weapon: 'starter-sword' },
  };

  return {
    character: equippedChar,
    stash,
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
    activePerks: ['reroll', 'banish', 'focus'],
    mapBounds: {
      width: 2400,
      height: 2400,
      spawnX: 1200,
      spawnY: 1200,
      isWalkable: (x, y) => x >= 100 && x <= 2300 && y >= 100 && y <= 2300,
    },
    rng: createSeededRng(20261206),
    ...overrides,
  };
}

function killSteamrider(sim: BattleSimulator): void {
  const { player } = sim.getState();
  const id = sim.spawnTestMonster({ defId: 'goblin_steam', x: player.x + 40, y: player.y, hp: 1, bornAtSec: -1 });
  expect(id).not.toBeNull();
  for (let frame = 0; frame < 70; frame++) {
    const state = sim.step(50, { moveX: 0, moveY: 0 });
    if (sim.drainEvents().some((event) => event.type === 'monster_die' && event.monsterId === id)) return;
    if (state.phase === 'picker' && state.pendingPicker) sim.choosePickerOption(0);
  }
  throw new Error('測試中的哥布靈蒸汽騎士沒有被普攻擊倒。');
}

describe('特殊副本的 1.4.0 挑戰版本', () => {
  /** 從開戰前的快照推進至首領全部登場，收集可比較的登場事件。 */
  function spawnArenaRoster(sim: BattleSimulator, config: BattleInitConfig, legacy: boolean): BattleEvent[] {
    sim.init(config);
    const snapshot = decodeRunSnapshot(encodeRunSnapshot({
      ...sim.toSnapshot(1),
      time: 59.99,
      ...(legacy && { arenaChallengeRules: undefined }),
    }))!;
    sim.fromSnapshot(snapshot, config);
    const events: BattleEvent[] = [];
    for (let i = 0; i < 45; i++) {
      sim.step(25, { moveX: 0, moveY: 0 });
      events.push(...sim.drainEvents());
    }
    return events.filter(({ type }) => type === 'boss_announce');
  }

  it('只在新特殊副本追加兩位 MVP，並於續玩恢復專屬數值', () => {
    const config = createTestConfig({ stageId: 'mvp_arena', seed: 405, expandedContent: false });
    const sim = createBattleSimulator();
    const events = spawnArenaRoster(sim, config, false);
    expect(events).toHaveLength(42);
    expect(events.slice(-3)).toEqual([
      expect.objectContaining({ defId: 'high_orc', tier: 'mini' }),
      expect.objectContaining({ defId: 'orc_hero', tier: 'mvp' }),
      expect.objectContaining({ defId: 'baphomet', tier: 'mvp' }),
    ]);
    const saved = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(2)))!;
    expect(saved).toMatchObject({ arenaChallengeRules: 1, nextBoss: 42 });
    expect(saved.mvpUntil).toBeUndefined();
    const resumed = createBattleSimulator().fromSnapshot(saved, config);
    expect(resumed.monsters).toEqual(expect.arrayContaining([
      expect.objectContaining({ defId: 'orc_hero', maxHp: 1500000, damage: 110, exp: 2600 }),
      expect.objectContaining({ defId: 'baphomet', maxHp: 1500000, damage: 120, exp: 3200 }),
    ]));
    expect(resolveStageScript('orc_village', true).bosses.at(-1)?.stats?.hp).toBe(4750000);
    expect(resolveStageScript('maze', true).bosses.at(-1)?.stats?.hp).toBe(3850000);
  });

  it('舊續玩沿用 40 位首領且同種子登場事件一致', () => {
    const legacy = createBattleSimulator();
    const oldConfig = createTestConfig({ stageId: 'mvp_arena', seed: 405 });
    const expected = spawnArenaRoster(legacy, oldConfig, true);
    expect(expected).toHaveLength(40);
    expect(expected.at(-1)).toMatchObject({ defId: 'high_orc' });
    expect(legacy.toSnapshot(2)).toMatchObject({ nextBoss: 40 });
    expect(legacy.toSnapshot(2).arenaChallengeRules).toBeUndefined();
    const newConfig = createTestConfig({ stageId: 'mvp_arena', seed: 405 });
    const events = spawnArenaRoster(createBattleSimulator(), newConfig, false);
    expect(events.slice(0, 40)).toEqual(expected);
  });

  it('塔樓的場次與錄製資料不使用特殊副本挑戰版本', () => {
    const sim = createBattleSimulator();
    sim.init(createTestConfig({ stageId: 'endless', seed: 405 }));
    expect(sim.toSnapshot(1).arenaChallengeRules).toBeUndefined();
    expect(resolveStageScript('endless', false, true, true, true, true))
      .toEqual(resolveStageScript('endless', false, true, true, true, false));
  });
});

describe('局內前期經驗規則', () => {
  it.each([
    { stageId: 'prontera' },
    { stageId: 'prt_castle', isStory: true },
    { stageId: 'mvp_arena' },
    { stageId: 'endless' },
  ])('$stageId 的新局以 3 點經驗升級', (mode) => {
    const sim = createBattleSimulator();
    const state = sim.init(createTestConfig(mode));
    expect(state.player.expNext).toBe(3);
    expect(state.earlyExpRules).toBe(true);
    sim.applyCheat({ kind: 'exp', amount: 2 });
    expect(sim.getState().player.level).toBe(1);
    sim.applyCheat({ kind: 'exp', amount: 1 });
    expect(sim.getState().player).toMatchObject({ level: 2, expNext: 6 });
  });

  it('新快照保存經驗曲線，舊快照缺少門檻時仍以原作門檻續玩', () => {
    const sim = createBattleSimulator();
    const config = createTestConfig();
    sim.init(config);
    sim.applyCheat({ kind: 'exp', amount: 2 });
    const saved = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(1)))!;
    expect(saved).toMatchObject({ earlyExpRules: 1, exp: 2, expNext: 3 });

    for (const expNext of [saved.expNext, undefined]) {
      const resumed = sim.fromSnapshot({ ...saved, expNext }, config);
      expect(resumed.player).toMatchObject({ level: 1, exp: 2, expNext: 3 });
      sim.applyCheat({ kind: 'exp', amount: 1 });
      expect(sim.getState().player).toMatchObject({ level: 2, expNext: 6 });
    }

    for (const expNext of [5, undefined]) {
      const resumed = sim.fromSnapshot({ ...saved, expNext, earlyExpRules: undefined }, config);
      expect(resumed.player).toMatchObject({ level: 1, exp: 2, expNext: 5 });
      expect(sim.toSnapshot(2).earlyExpRules).toBeUndefined();
      sim.applyCheat({ kind: 'exp', amount: 1 });
      expect(sim.getState().player.level).toBe(1);
      sim.applyCheat({ kind: 'exp', amount: 2 });
      expect(sim.getState().player).toMatchObject({ level: 2, expNext: 9 });
    }
  });
});

describe('傷害藥水候選倍率與續玩相容性', () => {
  it('新局寶箱採候選倍率，新快照保留規則及已抽到的手牌', () => {
    const sim = createBattleSimulator();
    let draws: number[] = [];
    const config = createTestConfig({ rng: () => draws.shift() ?? 0.02 });
    sim.init(config);
    draws = [0.02, 0.99, 0.02];
    expect(sim.applyCheat({ kind: 'chest' })).toBeNull();
    expect(sim.getState().pendingPicker?.choices[0]).toMatchObject({ targetId: 'p_dmg', rarity: 0, amount: 0.1 });

    const snapshot = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(1)))!;
    expect(snapshot.damagePotionRules).toBe(1);
    const restored = sim.fromSnapshot(snapshot, config);
    expect(restored.damagePotionRules).toBe(true);
    expect(restored.pendingPicker?.choices[0]).toMatchObject({ targetId: 'p_dmg', amount: 0.1 });
    expect(sim.choosePickerOption(0).player.runItemSlots.bag1?.vals).toEqual([0.1]);
  });

  it.each(['potion', 'p_dmg'])('舊快照以 %s 為鍵時保留既有藥水、原倍率重抽與已開手牌', (key) => {
    const sim = createBattleSimulator();
    const config = createTestConfig({ rng: () => 0.02 });
    const initial = sim.init(config);
    const legacy = sim.fromSnapshot({
      ...sim.toSnapshot(1), expeditionPlan: undefined, damagePotionRules: undefined,
      runItems: [[key, { vals: [0.24, 0.4], ...(key === 'potion' && { item: 'p_dmg', quality: 4 }) }]],
    }, config);

    expect(legacy.damagePotionRules).toBeUndefined();
    expect(legacy.player.runItemSlots.potion?.vals).toEqual([0.24, 0.4]);
    expect(legacy.player.stats.damageMult - initial.player.stats.damageMult).toBeCloseTo(0.64);
    expect(sim.applyCheat({ kind: 'chest' })).toBeNull();
    expect(sim.getState().pendingPicker?.choices[0]).toMatchObject({ targetId: 'p_dmg', rarity: 0, amount: 0.18 });

    const saved = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(2)))!;
    expect(saved.damagePotionRules).toBeUndefined();
    const restored = sim.fromSnapshot(saved, config);
    expect(restored.pendingPicker?.choices[0]).toMatchObject({ targetId: 'p_dmg', amount: 0.18 });
    const chosen = sim.choosePickerOption(0);
    expect(chosen.player.runItemSlots.potion?.vals).toEqual([0.24, 0.4, 0.18]);
    expect(chosen.player.stats.damageMult - initial.player.stats.damageMult).toBeCloseTo(0.82);
  });
});

describe('地上的肉與 HP', () => {
  it('滿 HP 時保留肉並拾取其他掉落物，受傷後只吃到回滿為止', () => {
    const sim = createBattleSimulator();
    const config = createTestConfig({ expandedContent: true });
    const { player } = sim.init(config);
    const saved = sim.toSnapshot(1);
    const ground = { x: player.x + 6, y: player.y - 20 };
    const drops = [
      { kind: 'meat', value: 30, ...ground },
      { kind: 'meat', value: 60, ...ground },
      { kind: 'gem_blue', value: 1, ...ground },
      { kind: 'zeny', value: 2, ...ground },
      { kind: 'loot', ref: 1104, value: 0, ...ground },
    ];
    const snapshot = decodeRunSnapshot(encodeRunSnapshot({ ...saved, pickups: drops }))!;
    expect(snapshot).toMatchObject({
      overflowRules: 1, secondJobSkillRules: 1, skillPoolRules: 1, earlyExpRules: 1,
      damagePotionRules: 1, deityCombatRules: 1, meatPickupRules: 1,
    });
    sim.fromSnapshot(snapshot, config);
    const full = sim.step(50, { moveX: 0, moveY: 0 });
    expect(full.player).toMatchObject({ hp: player.maxHp, exp: 1 });
    expect(full.loot.zeny).toBe(2);
    expect(full.pickups).toMatchObject(drops.slice(0, 2).map((drop) => ({ ...drop, magnetizing: false })));
    const events = sim.drainEvents();
    expect(events.filter((event) => event.type === 'pickup').map((event) => event.kind)).toEqual(['gem', 'zeny', 'gear']);
    expect(events).not.toContainEqual(expect.objectContaining({ type: 'sfx', sound: 'heal' }));

    sim.fromSnapshot({ ...sim.toSnapshot(2), hp: player.maxHp - 15 }, config);
    const healed = sim.step(50, { moveX: 0, moveY: 0 });
    expect(healed.player.hp).toBe(player.maxHp);
    expect(healed.pickups).toMatchObject([{ ...drops[1], magnetizing: false }]);
    expect(sim.drainEvents()).toContainEqual(expect.objectContaining({ type: 'pickup', kind: 'meat', value: 30 }));
  });

  it('舊快照缺少新旗標時，滿 HP 仍然會拾取肉', () => {
    const sim = createBattleSimulator();
    const config = createTestConfig();
    const { player } = sim.init(config);
    const resumed = sim.fromSnapshot({
      ...sim.toSnapshot(1), meatPickupRules: undefined,
      pickups: [{ kind: 'meat', x: player.x, y: player.y - 20, value: 30 }],
    }, config);
    expect(resumed.meatPickupRules).toBeUndefined();
    expect(sim.step(50, { moveX: 0, moveY: 0 }).pickups).toEqual([]);
    expect(sim.drainEvents()).toContainEqual(expect.objectContaining({ type: 'pickup', kind: 'meat' }));
    expect(sim.toSnapshot(2).meatPickupRules).toBeUndefined();
  });

  it('滿 HP 時寵物搬回金幣，略過同一位置上的肉', () => {
    const base = createTestConfig();
    const config: BattleInitConfig = {
      ...base,
      character: { ...base.character, pet: 'poring' },
      pets: { pets: { poring: { intimacy: 0, acc: false } }, training: { shared: { gather: 1 }, signatures: {} } },
    };
    const sim = createBattleSimulator();
    const { player } = sim.init(config);
    const ground = { x: player.x + player.stats.pickupRadius + 35, y: player.y - 20 };
    const meat = { kind: 'meat', value: 30, ...ground };
    sim.fromSnapshot({
      ...sim.toSnapshot(1), pickups: [meat, { kind: 'zeny', value: 3, ...ground }],
    }, config);
    runBattleSteps(75, () => sim.step(1_000 / 30, { moveX: 0, moveY: 0 }).loot.zeny === 0);
    const state = sim.getState();
    expect(state.pet?.id).toBe('poring');
    expect(state.player.hp).toBe(player.maxHp);
    expect(state.loot.zeny).toBe(3);
    expect(state.pickups).toMatchObject([{ ...meat, magnetizing: false }]);
    expect(state.pickups[0]?.petCarried).toBeUndefined();
  });
});

describe('後期關卡職業經驗門檻（原作 ec5e6d2）', () => {
  it.each([
    [1, 8, undefined], [11, 8, undefined], [12, 1, undefined], [13, 0, 12],
  ])('普隆德拉 Job Lv %i 的角色取得 %i Job 經驗', (jobLevel, jobExpGained, zeroJobExpStageCap) => {
    const config = createTestConfig();
    const sim = createBattleSimulator();
    sim.init({ ...config, character: { ...config.character, jobLevel } });
    killSteamrider(sim);
    const summary = sim.abort();
    expect(summary).toMatchObject({ baseExpGained: 25, jobExpGained });
    expect(summary.zeroJobExpStageCap).toEqual(
      zeroJobExpStageCap === undefined ? undefined : { level: zeroJobExpStageCap, rank: 1 },
    );
  });

  it('沉船劇情沿用沉船門檻，MVP 競技場不建立門檻及角色經驗', () => {
    expect(resolveStageScript('sunken_story').jobCap).toBe(25);
    expect(resolveStageScript('mvp_arena').jobCap).toBeUndefined();
    const sim = createBattleSimulator();
    sim.init(createTestConfig({ stageId: 'mvp_arena' }));
    killSteamrider(sim);
    expect(sim.abort()).toMatchObject({ baseExpGained: 0, jobExpGained: 0 });
  });

  it.each([
    // payon_cave 的原作 charExp 為 0.02，基礎經驗只有 1。
    { stageId: 'prontera', job: 'knight', jobLevel: 1, base: 25, expected: 0, cap: { level: 12, rank: 1 } },
    { stageId: 'payon_cave', job: 'knight', jobLevel: 1, base: 1, expected: 0, cap: { level: 49, rank: 1 } },
    { stageId: 'geffen', job: 'knight', jobLevel: 1, base: 25, expected: 96, cap: undefined },
    { stageId: 'geffen', job: 'swordsman', jobLevel: 49, base: 25, expected: 96, cap: undefined },
  ] as const)('$stageId 對 $job Job Lv $jobLevel 以累計等級比較門檻', ({ stageId, job, jobLevel, base, expected, cap }) => {
    const config = createTestConfig({ stageId });
    const sim = createBattleSimulator();
    sim.init({ ...config, character: { ...config.character, job, jobLevel } });
    killSteamrider(sim);
    const summary = sim.abort();
    expect(summary).toMatchObject({ baseExpGained: base, jobExpGained: expected });
    expect(summary.zeroJobExpStageCap).toEqual(cap);
  });

  it.each([
    ['geffen', 20, 3],
    ['goblin_camp', 26, 3],
    ['goblin_throne', 32, 3],
    ['pyramid', 38, 3.2],
  ] as const)('%s 在 Job Lv %i 達門檻時即開始折減', (stageId, jobCap, jobExpMult) => {
    expect(resolveStageScript(stageId)).toMatchObject({ jobCap, jobExpMult });
    for (const [offset, penalty] of [[-1, 1], [0, 0.1], [1, 0.01]]) {
      const config = createTestConfig({ stageId });
      const character = { ...config.character, job: 'knight' as const, promotion: 'knight' as const, jobLevel: jobCap + offset };
      const sim = createBattleSimulator();
      sim.init({ ...config, character });
      killSteamrider(sim);
      const gain = sim.toSnapshot(0).charExp;
      expect(gain.base).toBe(25);
      expect(gain.job).toBeCloseTo(25.2 * 1.275 * jobExpMult * penalty, 6);
    }
  });

  it('同一局升到門檻後，繼續遊玩或從存檔恢復都折減下次擊殺的經驗', () => {
    const setup = createTestConfig({ stageId: 'goblin_camp' });
    const config: BattleInitConfig = {
      ...setup,
      character: { ...setup.character, job: 'knight', promotion: 'knight', jobLevel: 25, jobExp: jobExperienceToNext(25) - 1 },
    };
    const sim = createBattleSimulator();
    sim.init(config);
    killSteamrider(sim);
    const snap = sim.toSnapshot(0);
    const fullGain = 25.2 * 1.275 * 3;
    expect(snap.charExp.job).toBeCloseTo(fullGain, 6);

    const decoded = decodeRunSnapshot(encodeRunSnapshot(snap))!;
    const resumed = createBattleSimulator();
    resumed.fromSnapshot(decoded, config);
    for (const run of [sim, resumed]) {
      killSteamrider(run);
      expect(run.toSnapshot(0).charExp.job).toBeCloseTo(fullGain * 1.1, 6);
    }
  });
});

describe('一般單機戰鬥快捷操作', () => {
  it('2／3 倍速固定步的戰況、事件與擊殺掉落和 1 倍速逐步相同', () => {
    const ticks = 240;
    const fixedStepMs = 1000 / 60;
    const traces = ([1, 2, 3] as const).map((speed) => {
      const sim = createBattleSimulator();
      const { player } = sim.init(createTestConfig());
      sim.setBattleSpeed(speed);
      expect(sim.spawnTestMonster({ defId: 'poring', x: player.x + 35, y: player.y, hp: 1, bornAtSec: -1 })).not.toBeNull();
      let tick = 0;
      const trace: { battle: Omit<BattleState, 'difficulty' | 'mapBounds'>; events: readonly BattleEvent[] }[] = [];
      for (let frame = 0; frame < ticks / speed; frame++) {
        runBattleSteps(speed, () => {
          const state = sim.step(fixedStepMs, { moveX: tick++ >= 90 ? 0.15 : 0, moveY: 0 });
          const { difficulty, mapBounds, ...battle } = state;
          trace.push({ battle, events: sim.drainEvents() });
          return true;
        });
      }
      expect(trace).toHaveLength(ticks);
      expect(trace.at(-1)?.battle.wave.elapsedMs).toBeCloseTo(4000);
      expect(trace.some(({ events }) => events.some((event) => event.type === 'monster_die'))).toBe(true);
      expect(trace.some(({ battle }) => battle.pickups.length > 0)).toBe(true);
      return trace;
    });
    expect(traces[1]).toEqual(traces[0]);
    expect(traces[2]).toEqual(traces[0]);
  });

  it('從難度設定開局，並以原作快照欄位還原倍速及兩個自動選取開關', () => {
    const config = createTestConfig({ difficulty: { ...DEFAULT_DIFFICULTY, pace: 2 } });
    const sim = createBattleSimulator();
    expect(sim.init(config)).toMatchObject({ difficulty: { pace: 2 }, autoPick: false, autoChest: false });
    sim.setBattleSpeed(3);
    sim.setAutoSelectSkills(true);
    sim.setAutoSelectChests(true);
    const snapshot = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(0)))!;
    expect(snapshot).toMatchObject({ difficulty: { pace: 3 }, autoPick: 1, autoChest: 1 });
    expect(sim.fromSnapshot(snapshot, config)).toMatchObject({ difficulty: { pace: 3 }, autoPick: true, autoChest: true });
    sim.setAutoSelectSkills(false);
    sim.setAutoSelectChests(false);
    expect(sim.toSnapshot(0).autoPick).toBeUndefined();
    expect(sim.toSnapshot(0).autoChest).toBeUndefined();
    expect(sim.init(config)).toMatchObject({ difficulty: { pace: 2 }, autoPick: false, autoChest: false });
  });

  it('目前手牌優先選關注技能，續玩後取得經驗也會自動選卡', () => {
    const sim = createBattleSimulator();
    const config = createTestConfig();
    sim.init(config);
    const snapshot = sim.toSnapshot(0);
    const choices: BattlePickerChoice[] = ['bash', 'magnum'].map((id) => ({
      kind: 'new_skill', id, targetId: id, titleKey: id, descriptionKey: id, icon: '', rarity: 1,
    }));
    sim.fromSnapshot({
      ...snapshot,
      level: 2,
      pendingLevelUps: 1,
      perks: { ...snapshot.perks, focused: ['magnum'] },
      hand: { level: [], angular: { source: 'level', choices } },
    }, config);

    const chosen = sim.setAutoSelectSkills(true);
    expect(chosen.player.skills.map(({ id }) => id)).toContain('magnum');
    expect(chosen.player.skills.map(({ id }) => id)).not.toContain('bash');
    const saved = sim.toSnapshot(0);
    sim.fromSnapshot({
      ...saved,
      pickups: [{ kind: 'gem_red', value: saved.expNext!, ...saved.player }],
    }, config);
    const next = sim.step(1000 / 60, { moveX: 0, moveY: 0 });
    expect(next.player.level).toBe(3);
    expect(next.phase).toBe('running');
    expect(next.pendingPicker).toBeNull();
  });

  it('續玩後自動選取相容寶箱，需替換的已儲存選項留給玩家', () => {
    const sim = createBattleSimulator();
    const config = createTestConfig();
    sim.init(config);
    const snapshot = sim.toSnapshot(0);
    const choice: BattlePickerChoice = {
      kind: 'run_item', id: 'hp', targetId: 'p_hp', titleKey: 'p_hp',
      descriptionKey: '', icon: '', rarity: 1, amount: 0.1,
    };
    const pending = {
      ...snapshot, expeditionPlan: undefined, autoChest: 1 as const,
      hand: { chest: [], angular: { source: 'chest', choices: [choice] } },
    };
    const chosen = sim.fromSnapshot(pending, config);
    expect(chosen.phase).toBe('running');
    expect(chosen.player.runItemSlots['potion']?.item).toBe('p_hp');

    const incompatible = sim.fromSnapshot({
      ...pending, runItems: [['potion', { item: 'p_regen', vals: [0.1], quality: 1 }]],
    }, config);
    expect(incompatible.pendingPicker?.choices).toEqual([choice]);
    expect(incompatible.player.runItemSlots['potion']?.item).toBe('p_regen');
  });
});

describe('DefaultBattleSimulator 端對端無畫面戰鬥模擬', () => {
  it('支援決定性移動、可行走邊界夾限、暫停與恢復', () => {
    const sim = createBattleSimulator();
    const initial = sim.init(createTestConfig());
    expect(initial.phase).toBe('running');
    expect(initial.player.x).toBe(1200);
    expect(initial.player.skills[0]?.isBasic).toBe(true);

    // 向右移動 200ms
    for (let i = 0; i < 4; i++) {
      sim.step(50, { moveX: 1, moveY: 0 });
    }
    const moved = sim.getState();
    expect(moved.player.x).toBeGreaterThan(1200);
    expect(moved.player.moving).toBe(true);

    // 暫停後 step 不應推進時間與座標
    sim.setPaused(true);
    const pausedTime = sim.getState().wave.elapsedMs;
    const pausedX = sim.getState().player.x;
    sim.step(50, { moveX: 1, moveY: 0 });
    expect(sim.getState().phase).toBe('paused');
    expect(sim.getState().wave.elapsedMs).toBe(pausedTime);
    expect(sim.getState().player.x).toBe(pausedX);

    // 恢復後繼續前進
    sim.setPaused(false);
    sim.step(50, { moveX: 1, moveY: 0 });
    expect(sim.getState().phase).toBe('running');
    expect(sim.getState().wave.elapsedMs).toBeGreaterThan(pausedTime);
  });

  it('可連續執行數百步戰鬥：生成怪物、自動施放技能、擊殺掉寶、升級選卡與傷害紀錄', () => {
    const sim = createBattleSimulator();
    sim.init(createTestConfig());

    let pickerOpened = false;
    let totalDamageEvents = 0;

    for (let frame = 0; frame < 600; frame++) {
      const state = sim.step(50, { moveX: 0, moveY: 0 });
      const events = sim.drainEvents();
      totalDamageEvents += events.filter((e) => e.type === 'damage' && !e.isPlayerTarget).length;

      if (state.phase === 'picker' && state.pendingPicker) {
        pickerOpened = true;
        // 驗證 reroll / focus / banish 在首次開啟時皆可正常運作
        if (state.pendingPicker.focusesLeft > 0) {
          sim.focusPickerOption(0);
        }
        if (sim.getState().pendingPicker!.rerollsLeft > 0) {
          sim.rerollPicker();
        }
        sim.choosePickerOption(0);
        expect(sim.getState().phase).toBe('running');
      }
    }

    const final = sim.getState();
    expect(totalDamageEvents).toBeGreaterThan(0);
    expect(final.wave.kills).toBeGreaterThan(0);
    expect(final.damageLog.length).toBeGreaterThan(0);
    expect(pickerOpened).toBe(true);
    expect(final.player.level).toBeGreaterThanOrEqual(2);
  });

  it('寶箱選單的「重抽」只從寶箱池抽，不會出現技能卡', () => {
    const sim = createBattleSimulator();
    sim.init(createTestConfig({ activePerks: ['reroll', 'reroll_card', 'banish', 'banish_up', 'focus'] }));
    sim.applyCheat({ kind: 'chest' });
    const opened = sim.getState().pendingPicker!;
    expect(opened.source).toBe('chest');
    expect(opened.choices.every((choice) => choice.kind === 'run_item')).toBe(true);

    // 整手重抽：仍全部是寶箱道具卡。
    const rerolled = sim.rerollPicker().pendingPicker!;
    expect(rerolled.choices.length).toBeGreaterThan(0);
    expect(rerolled.choices.every((choice) => choice.kind === 'run_item')).toBe(true);
    expect(rerolled.rerollsLeft).toBe(opened.rerollsLeft - 1);

    // 單卡重抽：仍留在同一格，不會換成技能卡。
    const before = rerolled.choices[0]!;
    const after = sim.rerollCard(0).pendingPicker!;
    const replaced = after.choices[0]!;
    expect(replaced.kind).toBe('run_item');
    expect(replaced.descriptionKey).toBe(before.descriptionKey);
    expect(after.rerollCardsLeft).toBe(rerolled.rerollCardsLeft - 1);
    expect(after.choices.filter((choice) => choice.kind !== 'run_item')).toHaveLength(0);

    // 寶箱卡不提供放逐強化。
    const beforeBanish = sim.getState().pendingPicker!.banishUpsLeft;
    sim.banishUpgrade(0);
    expect(sim.getState().pendingPicker!.banishUpsLeft).toBe(beforeBanish);
  });

  it('升級選單的重抽仍從技能池抽', () => {
    const sim = createBattleSimulator();
    sim.init(createTestConfig({ activePerks: ['reroll', 'reroll_card'] }));
    sim.applyCheat({ kind: 'levelup' });
    const opened = sim.getState().pendingPicker!;
    expect(opened.source).toBe('level');
    const rerolled = sim.rerollPicker().pendingPicker!;
    expect(rerolled.choices.length).toBeGreaterThan(0);
    expect(rerolled.choices.every((choice) => choice.kind !== 'run_item')).toBe(true);
  });

  it('放逐升級卡只替換該卡，並將技能從之後的選項移除', () => {
    const sim = createBattleSimulator();
    sim.init(createTestConfig({ activePerks: ['banish'] }));
    sim.applyCheat({ kind: 'levelup' });
    const before = sim.getState().pendingPicker!;
    const target = before.choices[1]!;

    const after = sim.banishPickerOption(1).pendingPicker!;

    expect(after.choices[0]).toEqual(before.choices[0]);
    expect(after.choices[2]).toEqual(before.choices[2]);
    expect(after.choices[1]!.targetId).not.toBe(target.targetId);
    expect(after.banishedIds).toContain(target.targetId);
    expect(after.banishesLeft).toBe(before.banishesLeft - 1);
  });

  it('舊續玩沒有 chestRerollRules 時仍限定寶箱池，快照往返保留新旗標', () => {
    // 即使關閉舊的重抽優化，也不能跨池。
    const legacySim = createBattleSimulator();
    legacySim.init(createTestConfig({ activePerks: ['reroll_card'], chestRerollRules: false }));
    legacySim.applyCheat({ kind: 'chest' });
    const legacyAfter = legacySim.rerollCard(0).pendingPicker!;
    expect(legacyAfter.choices[0]!.kind).toBe('run_item');

    // 新規則：整手與單卡重抽都留在寶箱池。
    const fresh = createBattleSimulator();
    fresh.init(createTestConfig({ activePerks: ['reroll', 'reroll_card'] }));
    fresh.applyCheat({ kind: 'chest' });
    expect(fresh.rerollPicker().pendingPicker!.choices.every((choice) => choice.kind === 'run_item')).toBe(true);
    expect(fresh.rerollCard(0).pendingPicker!.choices[0]!.kind).toBe('run_item');

    // 快照保留新旗標，重播與續玩都能沿用同一規則。
    const snapshot = fresh.toSnapshot();
    expect(snapshot.chestRerollRules).toBe(1);
    expect(isRunSnapshotV1(snapshot)).toBe(true);
    const restored = createBattleSimulator();
    restored.fromSnapshot(snapshot, createTestConfig());
    expect(restored.getState().chestRerollRules).toBe(true);
  });

  it('累積模式只在非劇情關卡啟用（原作 banking 排除 isStory）', () => {
    const normal = createBattleSimulator();
    normal.init(createTestConfig({ difficulty: { ...DEFAULT_DIFFICULTY, bank: 1 } }));
    expect(normal.getState().player.bankMode).toBe(true);
    const story = createBattleSimulator();
    story.init(createTestConfig({ difficulty: { ...DEFAULT_DIFFICULTY, bank: 1 }, isStory: true }));
    expect(story.getState().player.bankMode).toBe(false);
    const off = createBattleSimulator();
    off.init(createTestConfig({ difficulty: { ...DEFAULT_DIFFICULTY, bank: 0 } }));
    expect(off.getState().player.bankMode).toBe(false);
  });

  it('支援 Bank 模式累積升級並透過 openBankedPicker 手動開啟', () => {
    const sim = createBattleSimulator();
    sim.init(
      createTestConfig({
        difficulty: { ...DEFAULT_DIFFICULTY, bank: 1 },
      }),
    );

    for (let frame = 0; frame < 500; frame++) {
      const st = sim.step(50, { moveX: 0, moveY: 0 });
      expect(st.phase).toBe('running');
      if (st.player.bankedLevels > 0) break;
    }

    const beforeOpen = sim.getState();
    expect(beforeOpen.player.bankedLevels).toBeGreaterThan(0);

    const opened = sim.openBankedPicker();
    expect(opened.phase).toBe('picker');
    expect(opened.pendingPicker?.source).toBe('bank');

    sim.choosePickerOption(0);
    expect(sim.getState().player.bankedLevels).toBe(beforeOpen.player.bankedLevels - 1);
  });

  it('toSnapshot / fromSnapshot 完整往返且通過 RunSnapshotV1 驗證與序列化', () => {
    const sim = createBattleSimulator();
    const cfg = createTestConfig();
    sim.init(cfg);

    for (let i = 0; i < 300; i++) {
      const st = sim.step(50, { moveX: i % 2 === 0 ? 1 : 0, moveY: 0 });
      if (st.phase === 'picker') {
        sim.choosePickerOption(0);
      }
    }

    const snap = sim.toSnapshot(1733450000000);
    expect(isRunSnapshotV1(snap)).toBe(true);

    const encoded = encodeRunSnapshot(snap);
    const decoded = decodeRunSnapshot(encoded);
    expect(decoded).not.toBeNull();

    const restoredSim = createBattleSimulator();
    const restoredState = restoredSim.fromSnapshot(decoded!, cfg);

    expect(restoredState.wave.stageId).toBe('prontera');
    expect(restoredState.wave.kills).toBe(sim.getState().wave.kills);
    expect(restoredState.player.level).toBe(sim.getState().player.level);
    expect(restoredState.player.x).toBeCloseTo(sim.getState().player.x, 3);
    expect(restoredState.player.y).toBeCloseTo(sim.getState().player.y, 3);
    expect(restoredState.loot.zeny).toBe(sim.getState().loot.zeny);
  });

  it('擴充掉落旗標隨快照往返，缺省的舊快照沿用同種子擊殺事件', () => {
    const config = (expansionGearRules: boolean) => createTestConfig({
      stageId: 'orc_village', expandedContent: true, standaloneBalanceRules: true,
      expansionGearRules, rng: createSeededRng(402),
    });
    const legacy = createBattleSimulator();
    legacy.init(config(false));
    const legacySnapshot = decodeRunSnapshot(encodeRunSnapshot(legacy.toSnapshot(0)))!;
    expect(legacySnapshot.expansionGearRules).toBeUndefined();

    const resumed = createBattleSimulator();
    expect(resumed.fromSnapshot(legacySnapshot, config(true)).expansionGearRules).toBeUndefined();

    const fresh = createBattleSimulator();
    fresh.init(config(true));
    const newSnapshot = decodeRunSnapshot(encodeRunSnapshot(fresh.toSnapshot(0)))!;
    expect(newSnapshot.expansionGearRules).toBe(1);
    expect(decodeRunSnapshot(JSON.stringify({ ...newSnapshot, expansionGearRules: 2 }))).toBeNull();
    const restored = createBattleSimulator();
    expect(restored.fromSnapshot(newSnapshot, config(false)).expansionGearRules).toBe(true);

    const traces = [legacy, resumed, fresh, restored].map((sim) => {
      sim.drainEvents();
      expect(sim.spawnTestMonster({ defId: 'orc_hero', tier: 'mvp', x: 1300, y: 1200, hp: 1 })).not.toBeNull();
      sim.applyCheat({ kind: 'kill' });
      const events = sim.drainEvents();
      expect(events.some((event) => event.type === 'monster_die')).toBe(true);
      return { events, pickups: sim.getState().pickups };
    });
    expect(traces[1]).toEqual(traces[0]);
    expect(traces[3]).toEqual(traces[2]);
    expect(traces[0].pickups.some(({ kind }) => kind === 'gear')).toBe(false);
  });

  it('以 60 Hz 續玩 30 Hz 建立的快照，保留經過時間與座標', () => {
    const oldRun = createBattleSimulator();
    const config = createTestConfig({ isStory: true });
    const start = oldRun.init(config);
    const move = { moveX: 1, moveY: 0 };
    for (let i = 0; i < 30; i++) oldRun.step(1000 / 30, move);
    const snapshot = decodeRunSnapshot(encodeRunSnapshot(oldRun.toSnapshot(0)));
    expect(snapshot?.time).toBeCloseTo(1);

    const continued = createBattleSimulator();
    const resume = continued.fromSnapshot(snapshot!, config);
    expect(resume.wave.elapsedMs).toBe(1000);
    expect(resume.player.x).toBeCloseTo(oldRun.getState().player.x);
    for (let i = 0; i < 60; i++) continued.step(1000 / 60, move);
    expect(continued.getState().wave.elapsedMs).toBe(2000);
    expect(continued.getState().player.x - resume.player.x).toBeCloseTo(resume.player.x - start.player.x);
  });

  it('abort() 立即進入敗北並產出含經驗、擊殺與傷害統計的 BattleSummary', () => {
    const sim = createBattleSimulator();
    sim.init(createTestConfig());
    for (let i = 0; i < 200; i++) {
      const st = sim.step(50, { moveX: 0, moveY: 0 });
      if (st.phase === 'picker') sim.choosePickerOption(0);
    }

    const summary = sim.abort();
    expect(summary.victory).toBe(false);
    expect(summary.aborted).toBe(true);
    expect(summary.stageId).toBe('prontera');
    expect(summary.elapsedMs).toBeGreaterThan(0);
    expect(summary.kills).toBe(sim.getState().wave.kills);
    expect(summary.baseExpGained).toBeGreaterThanOrEqual(0);
    expect(sim.getState().phase).toBe('defeat');
  });

  it('無裝備弱角色進入高階關卡承受致命傷害後經 1.4 秒死亡計時進入敗北結算', () => {
    const sim = createBattleSimulator();
    const base = createCharacter(
      { name: 'GlassCannon', job: 'mage', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
      { id: 'sim-weak-1', createdAt: 1, characters: [] },
    );
    const weakChar = createTestConfig({
      character: { ...base, stats: { str: 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 }, equipped: {} },
      stash: normalizeAccountStash({}),
      stageId: 'glast_heim',
      difficulty: { ...DEFAULT_DIFFICULTY, hp: 3, damage: 3, speed: 2, count: 2 },
    });
    sim.init(weakChar);

    let defeated = false;
    for (let i = 0; i < 1200; i++) {
      const st = sim.step(50, { moveX: 0, moveY: 0 });
      if (st.phase === 'picker') sim.choosePickerOption(0);
      if (st.phase === 'defeat') {
        defeated = true;
        break;
      }
    }
    expect(defeated).toBe(true);
    const end = sim.getState();
    expect(end.player.dead).toBe(true);
    expect(end.summary?.victory).toBe(false);
    expect(end.summary?.aborted).toBe(false);
  });

  it.each([
    { earlyExpRules: false, expected: { hp: 154, kills: 22, level: 3, exp: 8, x: 1506, y: 1474, dmg: 906 } },
    // 新局依第一波的平均經驗掉落結晶。較晚升級會改變選卡時機與後續傷害。
    { earlyExpRules: true, expected: { hp: 156, kills: 24, level: 4, exp: 6, x: 1506, y: 1474, dmg: 826 } },
  ])('無天賦時前期經驗規則 $earlyExpRules 維持固定種子的 60 秒戰鬥結果',
    ({ earlyExpRules, expected }) => {
      const sim = createBattleSimulator();
      // 舊重播同時沒有 mixPool 旗標，沿用逐波怪物池。
      // 舊重播同時沒有怪物縮放旗標，沿用原本的滿值傷害。
      // 明確指定過去保障的核心，固定攻擊手段以隔離經驗規則。
      const original = createTestConfig();
      sim.init(createTestConfig({
        character: { ...original.character, expedition: { core: 'bash', banished: [] } },
        rng: createSeededRng(42), earlyExpRules,
        stageMixPoolRules: earlyExpRules, monsterScalingRules: earlyExpRules, stageRampRules: false,
      }));
      for (let i = 0; i < 1800; i++) {
        const state = sim.step(33, { moveX: Math.sin(i / 90), moveY: Math.cos(i / 70) });
        if (state.phase === 'picker') sim.choosePickerOption(0);
      }
      const end = sim.getState();
      // 舊重播鎖定既有結果，新局則鎖定提早取得選卡後的結果。
      expect({
        hp: end.player.hp,
        kills: end.wave.kills,
        level: end.player.level,
        exp: end.player.exp,
        x: Math.round(end.player.x),
        y: Math.round(end.player.y),
        dmg: end.damageLog.reduce((sum, entry) => sum + entry.totalDamage, 0),
      }).toEqual(expected);
    });

  it('天賦鉤子 guardUp 減免玩家受到的傷害（hurt 鉤子）', () => {
    const makeWeak = (talents: Record<string, number>): BattleInitConfig => {
      const base = createCharacter(
        { name: 'HookVictim', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
        { id: `hook-v-${Math.floor(Math.random() * 1e9)}`, createdAt: 1, characters: [] },
      );
      return createTestConfig({
        character: { ...base, stats: { str: 1, agi: 1, vit: 20, int: 1, dex: 1, luk: 1 }, equipped: {}, talents },
        stash: normalizeAccountStash({}),
        stageId: 'glast_heim',
        difficulty: { ...DEFAULT_DIFFICULTY, hp: 1, damage: 3, speed: 2, count: 1 },
        rng: createSeededRng(77),
      });
    };

    const plain = createBattleSimulator();
    plain.init(makeWeak({}));
    const guarded = createBattleSimulator();
    guarded.init(makeWeak({ 'swordsman.2.guard_up': 1 }));

    for (let i = 0; i < 400; i++) {
      const sp = plain.step(50, { moveX: 0, moveY: 0 });
      const sg = guarded.step(50, { moveX: 0, moveY: 0 });
      if (sp.phase === 'picker') plain.choosePickerOption(0);
      if (sg.phase === 'picker') guarded.choosePickerOption(0);
    }
    expect(guarded.getState().player.hp).toBeGreaterThanOrEqual(plain.getState().player.hp);
  });
});

describe('快照還原保留傷害彙整', () => {
  it('fromSnapshot 後 damageLog 保留原有傷害且結算重現同一組彙整', () => {
    const sim = createBattleSimulator();
    sim.init(createTestConfig({ rng: createSeededRng(42) }));
    sim.spawnTestMonster({ defId: 'poring', x: 1250, y: 1200 });
    for (let i = 0; i < 60; i++) sim.step(50, { moveX: 0, moveY: 0 });
    const before = sim.getState().damageLog;
    const snap = sim.toSnapshot(0);
    const sim2 = createBattleSimulator();
    sim2.init(createTestConfig({ rng: createSeededRng(42) }));
    sim2.fromSnapshot(snap, createTestConfig({ rng: createSeededRng(42) }));
    const after = sim2.getState().damageLog;
    expect(after.map((e) => e.totalDamage)).toEqual(before.map((e) => e.totalDamage));
  });
});

describe('新制裝備續玩', () => {
  it('新快照鎖定入場裝備，舊快照維持既有規則', () => {
    const base = createTestConfig();
    const shield = rollForgePilot({
      itemId: 2104, uid: 'new-shield', quality: ForgeQuality.Epic, cards: [], jewels: ['r.bash.2'],
    }, () => 0)!;
    const config = {
      ...base, character: { ...base.character, equipped: { ...base.character.equipped, shield: shield.uid } },
      stash: { ...base.stash, inventory: [...base.stash.inventory, shield] },
    };
    const sim = createBattleSimulator();
    sim.init(config);
    const saved = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot()))!;
    expect(saved.forgeLoadout?.gear).toContainEqual(shield);
    expect(saved.forgeLoadout?.relicRuneRules).toBe(1);
    sim.fromSnapshot(saved, base);
    expect(sim.toSnapshot().forgeLoadout).toEqual(saved.forgeLoadout);

    const { relicRuneRules: _relicRuneRules, ...legacyForgeLoadout } = saved.forgeLoadout!;
    sim.fromSnapshot({ ...saved, forgeLoadout: legacyForgeLoadout }, base);
    expect(sim.toSnapshot().forgeLoadout).toEqual(legacyForgeLoadout);

    const { forgeLoadout: _loadout, ...legacy } = saved;
    sim.fromSnapshot(legacy, config);
    expect(sim.toSnapshot().forgeLoadout).toBeUndefined();
  });
});

describe('char_exp 除錯事件', () => {
  it('作弊局輸出每殺的角色經驗明細，正常局不輸出', () => {
    const run = (cheat: boolean) => {
      const config = createTestConfig();
      const sim = createBattleSimulator();
      sim.init({ ...config, ...(cheat && { debugEvents: true }) });
      sim.spawnTestMonster({ defId: 'poring', x: config.mapBounds!.spawnX + 60, y: config.mapBounds!.spawnY, hp: 1 });
      const events: ReturnType<typeof sim.drainEvents>[number][] = [];
      for (let i = 0; i < 80; i++) {
        sim.step(50, { moveX: 0, moveY: 0 });
        events.push(...sim.drainEvents());
      }
      return events.filter((event) => event.type === 'char_exp');
    };
    expect(run(false)).toHaveLength(0);
    const logs = run(true);
    expect(logs.length).toBeGreaterThan(0);
    expect(logs[0]).toMatchObject({ defId: 'poring', mobLevel: 1, charLevel: 1 });
    expect(logs[0]).toMatchObject({ baseGain: expect.any(Number), jobGain: expect.any(Number) });
  });
});
