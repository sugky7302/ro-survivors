import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '../inventory/account-stash';
import { DEFAULT_CHARACTER_LOOK, createCharacter } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import type { CharacterJobId } from '../characters/character.types';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';

import { executeActiveSkill, createRuntimeSkillSlot } from '../skills/skill-executor';
import { createBattleSimulator, DefaultBattleSimulator } from './battle-simulator';
import type { BattleInitConfig } from './battle-init';

function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeConfig(overrides: {
  job?: CharacterJobId;
  promotion?: CharacterJobId;
  talents?: Record<string, number>;
  stageId?: string;
  testInitialSkills?: BattleInitConfig['testInitialSkills'];
  seed?: number;
} = {}): BattleInitConfig {
  const base = createCharacter(
    {
      name: 'IntegHero',
      job: overrides.job ?? 'swordsman',
      slot: 0,
      look: DEFAULT_CHARACTER_LOOK,
      stats: initialStats(),
    },
    { id: 'integ-hero-1', createdAt: 1, characters: [] },
  );
  return {
    character: {
      ...base,
      promotion: overrides.promotion,
      level: 30,
      jobLevel: 30,
      stats: { str: 50, agi: 20, vit: 40, int: 50, dex: 30, luk: 10 },
      talents: overrides.talents ?? {},
    },
    stash: normalizeAccountStash({}),
    stageId: overrides.stageId ?? 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
    isStory: true, // 關閉自然波次出怪，確保測試只受 spawnTestMonster 控制
    mapBounds: {
      width: 2400,
      height: 2400,
      spawnX: 1200,
      spawnY: 1200,
      isWalkable: (x, y) => x >= 64 && x <= 2336 && y >= 64 && y <= 2336,
    },
    testInitialTalentEffects: overrides.talents,
    testInitialSkills: overrides.testInitialSkills,
    rng: createSeededRng(overrides.seed ?? 20261206),
  };
}

describe('模擬器整合測試：天賦鉤子（cast / damageMult / kill / burnRamp）與怪物特殊行為', () => {
  it('cast 天賦鉤子（comboLink）：施放 chain_combo 時大幅縮短 combo_finish 剩餘冷卻', () => {
    const run = (talents: Record<string, number>) => {
      const sim = createBattleSimulator();
      sim.init(
        makeConfig({
          job: 'acolyte',
          promotion: 'monk',
          talents,
          testInitialSkills: ['combo_finish', 'chain_combo'],
          seed: 101,
        }),
      );
      sim.spawnTestMonster({ defId: 'poring', x: 1250, y: 1200, hp: 50_000 });
      // 跑過開場 400ms 冷卻與兩招施放窗口（combo_finish 先開冷卻，隨後 chain_combo 觸發 comboLink 縮減其冷卻）
      for (let i = 0; i < 20; i++) sim.step(50, { moveX: 0, moveY: 0 });
      return sim.getState().player.skills.find((s) => s.id === 'combo_finish')?.cooldownMs ?? 0;
    };

    const cdWithout = run({});
    const cdWithComboLink = run({ 'monk.1.s1b2': 3 });
    expect(cdWithout).toBeGreaterThan(0);
    expect(cdWithComboLink).toBeLessThan(cdWithout);
  });

  it('damageMult 天賦鉤子（lexAeterna）：對帶 Signum 標記目標施放 holy_light 傷害顯著提升', () => {
    const run = (talents: Record<string, number>) => {
      const sim = createBattleSimulator();
      sim.init(
        makeConfig({
          job: 'acolyte',
          talents,
          testInitialSkills: ['holy_light'],
          seed: 202,
        }),
      );
      sim.spawnTestMonster({
        defId: 'poring',
        x: 1240,
        y: 1200,
        hp: 100_000,
        statuses: { signumMs: 10_000, signumValue: 0.5 },
      });
      for (let i = 0; i < 40; i++) sim.step(50, { moveX: 0, moveY: 0 });
      return sim.getState().damageLog.find((d) => d.skillId === 'holy_light')?.totalDamage ?? 0;
    };

    const baseDmg = run({});
    const boostedDmg = run({ 'acolyte.1.lex_aeterna': 1 });
    expect(baseDmg).toBeGreaterThan(0);
    expect(boostedDmg).toBeGreaterThan(baseDmg);
  });

  it.each(['firebolt', 'lightning', 'coldbolt'])('%s 的延遲命中只讓原生冰箭觸發擊殺天賦', skill => {
    const sim = new DefaultBattleSimulator();
    sim.init(makeConfig({ job: 'mage', talents: { 'mage.1.slow': 1, 'mage.1.eternal_winter': 1 } }));
    sim.skills.length = 0;
    const id = sim.spawnTestMonster({ defId: 'poring', x: 1235, y: 1200, hp: 1, statuses: { freezeMs: 10_000 } })!;
    sim.spawnTestMonster({ defId: 'lunatic', x: 1265, y: 1200, hp: 50_000 });
    const host = sim.buildSkillHost(sim.getBuffSnapshot());
    expect(executeActiveSkill(createRuntimeSkillSlot(skill, false), host, undefined, host.findEnemyById!(id)!)).toBe(true);
    for (let i = 0; i < 15; i++) sim.step(50, { moveX: 0, moveY: 0 });
    const events = sim.drainEvents();
    expect(events.some(e => e.type === 'damage' && e.skillId === 'coldbolt')).toBe(true);
    expect(events.some(e => e.type === 'fx' && e.fx === 'fx_ice_burst')).toBe(skill === 'coldbolt');
  });

  it('kill 天賦鉤子（iceBurst）：擊殺凍結目標時對鄰近敵人觸發冰爆傷害與特效', () => {
    const sim = createBattleSimulator();
    sim.init(
      makeConfig({
        job: 'mage',
        talents: { 'mage.1.eternal_winter': 1 },
        testInitialSkills: ['firebolt'],
        seed: 303,
      }),
    );
    // 目標 A（凍結、maxHp 40，被擊殺後引爆 10% maxHp 冰爆傷及鄰近目標 B）
    sim.spawnTestMonster({
      defId: 'poring',
      x: 1235,
      y: 1200,
      hp: 40,
      statuses: { freezeMs: 10_000 },
    });
    const neighborId = sim.spawnTestMonster({
      defId: 'lunatic',
      x: 1265,
      y: 1200,
      hp: 50_000,
    });
    expect(neighborId).not.toBeNull();

    let sawIceBurstFx = false;
    for (let i = 0; i < 60; i++) {
      sim.step(50, { moveX: 0, moveY: 0 });
      const events = sim.drainEvents();
      if (events.some((e) => e.type === 'fx' && e.fx === 'fx_ice_burst')) {
        sawIceBurstFx = true;
        expect(events).toContainEqual({ type: 'shake', durationMs: 150, magnitude: 3 });
      }
    }
    const state = sim.getState();
    const coldbolt = state.damageLog.find((d) => d.skillId === 'coldbolt');
    const neighbor = state.monsters.find((m) => m.id === neighborId);
    expect(sawIceBurstFx).toBe(true);
    expect(coldbolt?.totalDamage).toBe(22);
    expect(coldbolt?.byPart).toEqual({ 'Estallido helado': 22 });
    expect(state.damageLog.some(({ skillId }) => skillId === 'frost_diver')).toBe(false);
    expect(neighbor?.hp ?? 50_000).toBeLessThan(50_000);
  });

  it('火箭術不會提高怒爆的燃燒傷害', () => {
    // 比較舊技能槽被忽略後，怒爆的燃燒是否仍有額外加成。
    const measureSecondMagnumBurnDps = (skills: readonly string[]) => {
      const sim = createBattleSimulator();
      const config = {
        ...makeConfig({
          job: 'swordsman',
          talents: { 'swordsman.0.magnum_inferno': 1 },
          testInitialSkills: skills,
        }),
        rng: () => 0.99, // 排除隨機爆擊干擾，精確比較燃燒 DPS 倍率
      };
      sim.init(config);
      if (skills.includes('firebolt')) {
        sim.fromSnapshot({
          ...sim.toSnapshot(1),
          runItems: [['skill', { item: 'firebolt', vals: [1], quality: 1 }]],
        }, config);
      }
      const id = sim.spawnTestMonster({ defId: 'poring', x: 1245, y: 1200, hp: 500_000 });
      let maxDps = 0;
      for (let i = 0; i < 260; i++) {
        sim.step(50, { moveX: 0, moveY: 0 });
        const dps = sim.getState().monsters.find((m) => m.id === id)?.statuses.burnDps ?? 0;
        if (dps > maxDps) maxDps = dps;
      }
      return maxDps;
    };

    const burnWithoutFirebolt = measureSecondMagnumBurnDps(['magnum']);
    const burnWithFirebolt = measureSecondMagnumBurnDps(['firebolt', 'magnum']);
    expect(burnWithoutFirebolt).toBeGreaterThan(0);
    expect(burnWithFirebolt).toBeCloseTo(burnWithoutFirebolt);
  });

  it('Mastering 分裂（¡Me parto en Porings!）：召喚出 8 隻 Poring', () => {
    const sim = createBattleSimulator();
    sim.init({ ...makeConfig({ seed: 505 }), seed: 505 });
    sim.spawnTestMonster({
      defId: 'mastering',
      tier: 'mvp',
      // 2500 ms 時仍在召喚的 700 距離內，並在其他招式的 650 距離外。
      x: 2140,
      y: 1200,
      hp: 500_000,
    });

    for (let i = 0; i < 49; i++) sim.step(50, { moveX: 0, moveY: 0 });
    expect(sim.getState().monsters.filter((m) => m.defId === 'poring')).toHaveLength(0);
    sim.step(50, { moveX: 0, moveY: 0 });
    expect(sim.drainEvents()).toContainEqual(expect.objectContaining({
      type: 'boss_cast', nameKey: '¡Me parto en Porings!',
    }));
    const porings = sim.getState().monsters.filter((m) => m.defId === 'poring');
    expect(porings.length).toBe(8);
  });

  it('蟲蛋孵化（thief_bug_egg）：滿 15 秒後孵化為 thief_bug 並移除卵體', () => {
    const sim = createBattleSimulator();
    sim.init(makeConfig({ seed: 606 }));
    const eggId = sim.spawnTestMonster({
      defId: 'thief_bug_egg',
      x: 1650,
      y: 1200,
      hp: 50_000,
      bornAtSec: -15,
    });

    sim.step(100, { moveX: 0, moveY: 0 });
    const state = sim.getState();
    expect(state.monsters.some((m) => m.id === eggId)).toBe(false);
    expect(state.monsters.some((m) => m.defId === 'thief_bug')).toBe(true);
  });

  it('海洋球引信到期時只顯示一次爆發特效並傷害範圍內的玩家', () => {
    const sim = createBattleSimulator();
    sim.init(makeConfig({ seed: 707 }));
    const beforeHp = sim.getState().player.hp;
    const sphereId = sim.spawnTestMonster({
      defId: 'marine_sphere',
      x: 1240,
      y: 1200,
      hp: 50_000,
      bornAtSec: -10,
    });

    sim.step(100, { moveX: 0, moveY: 0 });
    const state = sim.getState();
    expect(state.monsters.some((m) => m.id === sphereId)).toBe(false);
    expect(state.player.hp).toBeLessThan(beforeHp);
    const events = sim.drainEvents();
    expect(events.filter((event) => event.type === 'sfx' && event.sound === 'water_spray')).toEqual([
      { type: 'sfx', sound: 'water_spray', volume: 0.45, limit: 3 },
    ]);
    expect(events.filter((event) => event.type === 'boss_area_fx')).toEqual([
      { type: 'boss_area_fx', style: 'wave', terrainOverlay: true, area: {
        kind: 'ring', x: expect.any(Number), y: 1200, innerRadius: 84, radius: 120,
      } },
    ]);
    expect(events.some((event) => event.type === 'shake')).toBe(false);
    sim.step(50, { moveX: 0, moveY: 0 });
    expect(sim.drainEvents().some((event) => event.type === 'boss_area_fx' ||
      (event.type === 'sfx' && event.sound === 'water_spray'))).toBe(false);
  });

  it('墨蛇引信到期時即使沒有命中玩家，仍在爆發位置顯示墨圈', () => {
    const sim = createBattleSimulator();
    sim.init(makeConfig({ seed: 707 }));
    const beforeHp = sim.getState().player.hp;
    sim.spawnTestMonster({ defId: 'ink_snake', x: 1550, y: 1200, hp: 50_000, bornAtSec: -7 });

    sim.step(50, { moveX: 0, moveY: 0 });

    expect(sim.getState().player.hp).toBe(beforeHp);
    const events = sim.drainEvents();
    expect(events.filter((event) => event.type === 'sfx' && event.sound === 'ef_poisonattack')).toEqual([
      { type: 'sfx', sound: 'ef_poisonattack', volume: 0.45, limit: 3 },
    ]);
    expect(events.filter((event) => event.type === 'boss_area_fx')).toEqual([
      { type: 'boss_area_fx', style: 'ink_burst', terrainOverlay: true, area: {
        kind: 'ring', x: expect.any(Number), y: 1200, innerRadius: expect.closeTo(92.4), radius: 132,
      } },
    ]);
  });

  it.each(['kobold_archer', 'goblin_archer'])('%s 缺少出招音效時仍照常發射箭矢', (defId) => {
    const sim = createBattleSimulator();
    sim.init(makeConfig({ seed: 707 }));
    const id = sim.spawnTestMonster({ defId, x: 1490, y: 1200, hp: 50_000 });
    sim.drainEvents();

    for (let step = 0; step < 12; step++) sim.step(50, { moveX: 0, moveY: 0 });
    expect(sim.getState().monsters.find((monster) => monster.id === id)?.telegraph).toMatchObject({ kind: 'arrow' });
    for (let step = 0; step < 6; step++) sim.step(50, { moveX: 0, moveY: 0 });

    expect(sim.getState().projectiles).toContainEqual(expect.objectContaining({ owner: 'monster', fx: 'fx_arrow' }));
    expect(sim.drainEvents().filter((event) => event.type === 'sfx')).toEqual([]);
  });

  it.each([
    // 第 403 批：獸人弓箭手改用原作 1.4 的弓箭音效。
    { defId: 'orc_archer', sound: 'orc_village_orc_archer_attack', phase: 'release', hitSound: 'hit_arrow' },
    { defId: 'cruiser', sound: 'skel_archer_attack', phase: 'release' },
    { defId: 'gazeti', sound: 'hydra_attack', phase: 'windup' },
    { defId: 'skel_archer', sound: 'skel_archer_attack', phase: 'windup' },
    { defId: 'hydra', sound: 'hydra_attack', phase: 'windup' },
  ])('$defId 依攻擊階段播放指定音效', ({ defId, sound, phase, hitSound }) => {
    const sim = createBattleSimulator();
    sim.init({ ...makeConfig(), rng: () => 0.9 });
    const id = sim.spawnTestMonster({ defId, x: 1420, y: 1200, hp: 50_000, bornAtSec: -10 });
    sim.drainEvents();
    const frames = Array.from({ length: 48 }, () => {
      const state = sim.step(50, { moveX: 0, moveY: 0 });
      return { state, events: sim.drainEvents() };
    });
    const skillId = `mob_${defId}`;
    const windup = frames.find(({ state }) => state.monsters.some((m) => m.id === id && m.telegraph));
    const release = frames.find(({ state }) => state.projectiles.some((p) => p.skillId === skillId));
    const impact = frames.find(({ events }) =>
      events.some((e) => e.type === 'damage' && e.isPlayerTarget && e.skillId === skillId));
    const expectedStart = phase === 'release' ? release : windup;
    const events = frames.flatMap((frame) => frame.events);
    expect(expectedStart?.events).toContainEqual({ type: 'sfx', sound, volume: 0.3, limit: 3 });
    expect(events.filter((e) => e.type === 'sfx' && e.sound === sound)).toHaveLength(1);
    expect(impact).toBeDefined();
    if (hitSound) {
      expect(impact?.events).toContainEqual({ type: 'sfx', sound: hitSound, volume: 0.3, limit: 3 });
      expect(events.filter((e) => e.type === 'sfx' && e.sound === hitSound)).toHaveLength(1);
    } else {
      expect(events.some((e) => e.type === 'sfx' && e.sound === 'hit_arrow')).toBe(false);
    }
  });

  it('獸人弓箭手的箭射偏時只播放發射音效', () => {
    const sim = createBattleSimulator();
    sim.init({ ...makeConfig(), rng: () => 0.9 });
    sim.spawnTestMonster({ defId: 'orc_archer', x: 1420, y: 1200, hp: 50_000, bornAtSec: -10 });

    for (let i = 0; i < 18; i++) sim.step(50, { moveX: 0, moveY: 0 });
    expect(sim.getState().projectiles.some((p) => p.skillId === 'mob_orc_archer')).toBe(true);
    expect(sim.drainEvents()).toContainEqual({ type: 'sfx', sound: 'orc_village_orc_archer_attack', volume: 0.3, limit: 3 });
    sim.moveStoryPlayer(1200, 1390);
    for (let i = 0; i < 20; i++) sim.step(50, { moveX: 0, moveY: 0 });
    expect(sim.drainEvents().some((e) => e.type === 'sfx' && e.sound === 'hit_arrow')).toBe(false);
  });

  it('曼陀羅草破土上限（mandragora cap = 6）：場上已有 6 隻時波次不再生成第 7 隻', () => {
    const sim = createBattleSimulator();
    const cfg = makeConfig({ stageId: 'prontera', seed: 808 });
    sim.init({ ...cfg, isStory: false });
    // 預先放滿 6 隻 mandragora 在遠離玩家的位置
    for (let i = 0; i < 6; i++) {
      sim.spawnTestMonster({
        defId: 'mandragora',
        x: 2000 + i * 30,
        y: 2000,
        hp: 999_999,
      });
    }
    // 推進波次（涵蓋 mandragora 波段），數量不可超過上限 6
    for (let i = 0; i < 120; i++) {
      const st = sim.step(100, { moveX: 0, moveY: 0 });
      if (st.phase === 'picker') sim.choosePickerOption(0);
    }
    const mandragoras = sim.getState().monsters.filter((m) => m.defId === 'mandragora');
    expect(mandragoras.length).toBeLessThanOrEqual(6);
  });

  it('Tier 3 臨時單位擊殺不計入 killsByMonster，一般怪物正常計入', () => {
    const sim = createBattleSimulator();
    sim.init(makeConfig({ seed: 909 }));
    sim.spawnTestMonster({ defId: 'poring', x: 1230, y: 1200, hp: 1, isT3Unit: true });
    sim.spawnTestMonster({ defId: 'lunatic', x: 1235, y: 1200, hp: 1, isT3Unit: false });

    for (let i = 0; i < 25; i++) sim.step(50, { moveX: 0, moveY: 0 });
    const killsBy = sim.getState().wave.killsByMonster;
    expect(killsBy['poring'] ?? 0).toBe(0);
    expect(killsBy['lunatic'] ?? 0).toBe(1);
  });
});
