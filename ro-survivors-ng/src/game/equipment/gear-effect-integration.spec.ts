import { describe, expect, it } from 'vitest';
import { DEFAULT_CHARACTER_LOOK, createCharacter } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { decodeRunSnapshot, encodeRunSnapshot } from '../saves/run-session/snapshot-codec';
import { type GearInstance, normalizeAccountStash } from '../inventory/account-stash';
import { arenaVersionRules, expeditionConfigs } from '../modes/expedition/expedition-config';
import { buildArenaTowerReplay } from '../modes/endless-tower/recording';
import type { BattleInitConfig } from '../runtime/battle-init';
import type { BattleState } from '../runtime/battle-state';
import { createBattleSimulator, DefaultBattleSimulator } from '../runtime/battle-simulator';

/** 建立帶指定裝備效果的最小戰鬥設定。 */
function config(effectIds: readonly string[], overrides: Partial<BattleInitConfig> = {}): BattleInitConfig {
  const sword: GearInstance = {
    uid: 'starter-sword', itemId: 1104, quality: 8, refine: 0, tier: 1, ilvl: 15,
    affixes: [{ stat: 'str', value: 12 }], cards: [null], gearEffects: effectIds,
  };
  const stash = normalizeAccountStash({ inventory: [sword] });
  const base = createCharacter(
    { name: 'Gear hero', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'gear-hero', createdAt: 1, characters: [] },
  );
  return {
    character: { ...base, stats: { str: 30, agi: 20, vit: 20, int: 5, dex: 15, luk: 10 }, equipped: { weapon: 'starter-sword' } },
    stash,
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
    activePerks: [],
    mapBounds: { width: 2400, height: 2400, spawnX: 1200, spawnY: 1200, isWalkable: () => true },
    gearEffectIds: effectIds,
    ...overrides,
  } as BattleInitConfig;
}

describe('裝備效果接到戰鬥事件', () => {
  it('已穿戴裝備的效果會出現在局內狀態', () => {
    const sim = createBattleSimulator();
    sim.init(config(['vigil', 'hoard']));
    expect(sim.getState().gearEffectIds).toEqual(['vigil', 'hoard']);
  });

  it('靜默守望：靜止 2 秒後獲得護盾並記在累計次數', () => {
    const sim = createBattleSimulator();
    sim.init(config(['silent_watch']));
    expect(sim.getState().player.shield).toBe(0);
    for (let i = 0; i < 60; i++) sim.step(50, { moveX: 0, moveY: 0 });
    const state = sim.getState();
    expect(state.player.shield).toBeGreaterThan(0);
    expect(state.gearEffectState?.totals['silent_watch']).toBe(1);
  });

  it('舊版囤積仍放大第五顆結晶', () => {
    /** 只暴露拾取與狀態讀取，供舊版結晶測試直接觸發拾取。 */
    type PickupHost = { collectPickup: (p: unknown) => void; getState: () => BattleState; init: (c: BattleInitConfig) => void };
    const sim = createBattleSimulator() as unknown as PickupHost;
    sim.init(config(['hoard'], { gearEffectRules: 1 }));
    const before = sim.getState().player.exp;
    /** 以固定數值和不同識別碼建立結晶，避免重複拾取同一項。 */
    const gem = (id: number) => ({
      id, kind: 'gem' as const, x: 1200, y: 1200, value: 10, magnetizing: false, vacuum: false, dead: false,
    });
    for (let i = 0; i < 4; i++) sim.collectPickup(gem(i));
    const afterFour = sim.getState().player.exp;
    sim['collectPickup'](gem(4));
    const afterFive = sim.getState().player.exp;
    expect(afterFive - afterFour).toBeGreaterThan(afterFour - before);
    expect(sim.getState().gearEffectState?.totals['hoard']).toBe(1);
  });

  it('裝備效果的冷卻與累計會寫進快照並還原', () => {
    const sim = createBattleSimulator();
    sim.init(config(['silent_watch']));
    for (let i = 0; i < 60; i++) sim.step(50, { moveX: 0, moveY: 0 });
    const snapshot = sim.toSnapshot(0);
    expect(snapshot.gearEffectIds).toEqual(['silent_watch']);
    expect(snapshot.gearEffectState).toBeTruthy();
    const resumed = createBattleSimulator();
    resumed.fromSnapshot(snapshot, config(['silent_watch']));
    expect(resumed.getState().gearEffectState?.totals['silent_watch']).toBe(1);
  });
});

/** 啟動完整模擬器，讓整合測試可控制擲骰、敵人及固定步。 */
function startRules(effectIds: readonly string[], rules: false | 1 | 2 = 2, overrides: Partial<BattleInitConfig> = {}) {
  const settings = config(effectIds, { gearEffectRules: rules, rng: () => 0, isStory: true, ...overrides });
  const simulator = new DefaultBattleSimulator();
  simulator.init(settings);
  return { simulator, settings };
}

/** 推進指定毫秒，保留正式最多 50 ms 的步進限制。 */
function wait(simulator: DefaultBattleSimulator, milliseconds: number): void {
  for (let ms = 0; ms < milliseconds; ms += 50) {
    simulator.step(Math.min(50, milliseconds - ms), { moveX: 0, moveY: 0 });
  }
}

describe('戰場 session 的裝備效果版號', () => {
  it.each([undefined, 1, 2] as const)('塔樓錄製、開播及回跳皆沿用版本 %s', (version) => {
    const settings = config(['hoard'], { stageId: 'endless', gearEffectRules: version ?? false });
    const state = createBattleSimulator().init(settings);
    const replay = buildArenaTowerReplay(settings, state, {
      startFloor: 1, highestClearedFloor: 1, floorsNext: null, clearedFloors: 1,
      score: 10, pointsEarned: 0, bestCombo: 0, bloodSavageUnlocked: false,
    }, {
      seed: 123, startedAt: 1, tickRate: 60, totalTicks: 0, runs: [], picks: [],
    }, () => undefined);
    expect(replay.gearEffectRules).toBe(version);

    const { base, initial } = expeditionConfigs(config(['hoard'], { stageId: 'endless' }), {
      seed: replay.seed, rules: arenaVersionRules(replay), debugEvents: false,
      replay, walkGrid: null, isWalkable: () => true,
    });
    expect(initial.gearEffectRules).toBe(version ?? false);
    expect(base.gearEffectRules).toBe(version ?? false);
  });
});

describe('裝備效果版 2', () => {
  it('沒有版本的早期快照續玩時仍停用裝備效果', () => {
    const { simulator, settings } = startRules(['silent_watch'], false);
    const saved = decodeRunSnapshot(encodeRunSnapshot(simulator.toSnapshot(0)))!;
    expect(saved.gearEffectRules).toBeUndefined();
    const resumed = new DefaultBattleSimulator();
    resumed.fromSnapshot(saved, { ...settings, gearEffectRules: 2 });
    wait(resumed, 2200);
    expect(resumed.getState().player.shield).toBe(0);
    expect(resumed.getState().gearEffectIds).toBeUndefined();
  });

  it.each([1, 2] as const)('疾風殘影版 %i 沿用該局的額外閃避結算', (rules) => {
    const { simulator } = startRules(['gale_afterimage'], rules);
    simulator.addOrRefreshBuff('speed', 0.08, 6000);
    const hp = simulator.hp;
    simulator.hurtPlayer(20, undefined, true);
    expect(hp - simulator.hp).toBe(rules === 2 ? 0 : 20);
    expect(simulator.drainEvents()).toContainEqual(expect.objectContaining({
      type: 'player_avoid', blocked: rules === 1,
    }));
    expect(simulator.gearEffectState.totals['gale_afterimage']).toBe(1);
  });

  it.each([1, 2] as const)('殘影步版 %i 對一般閃避套用該局的觸發規則與冷卻', (rules) => {
    const { simulator } = startRules(['afterimage_step'], rules);
    simulator.addOrRefreshBuff('flee', 0.5, 6000);
    const skill = simulator.skills[0]!;
    skill.cooldownMs = 1000;
    const hp = simulator.hp;
    simulator.hurtPlayer(20, undefined, false);
    expect(simulator.hp).toBe(hp);
    expect(skill.cooldownMs).toBe(rules === 2 ? 600 : 1000);
    simulator.hurtPlayer(20, undefined, false);
    expect(skill.cooldownMs).toBe(rules === 2 ? 600 : 1000);
    expect(simulator.gearEffectState.cooldowns['afterimage_step']).toBe(rules === 2 ? 3000 : undefined);
  });

  it('決意續玩後累計滿五秒，僅減少下一次實際扣血', () => {
    const { simulator, settings } = startRules(['resolve']);
    simulator.hurtPlayer(20, undefined, true);
    wait(simulator, 3000);
    const saved = decodeRunSnapshot(encodeRunSnapshot(simulator.toSnapshot(0)))!;
    expect(saved.gearEffectRules).toBe(2);
    const resumed = new DefaultBattleSimulator();
    resumed.fromSnapshot(saved, { ...settings, gearEffectRules: 1 });
    expect(resumed.getState().gearEffectRules).toBe(2);
    wait(resumed, 2000);
    const hp = resumed.hp;
    resumed.shield = 20;
    resumed.hurtPlayer(20, undefined, true);
    expect(resumed.hp).toBe(hp);
    resumed.hurtPlayer(20, undefined, true);
    expect(hp - resumed.hp).toBe(17);
    resumed.hurtPlayer(20, undefined, true);
    expect(hp - resumed.hp).toBe(37);
    expect(resumed.gearEffectState.totals['resolve']).toBe(1);
  });

  it('新版聖痕忽略自然再生，但靜音的吸血仍屬治療事件', () => {
    const { simulator } = startRules(['stigmata']);
    simulator.hurtPlayer(50, undefined, true);
    const before = simulator.hp;
    simulator.healPlayer(1, false, 'natural');
    expect(simulator.hp - before).toBe(1);
    simulator.healPlayer(1, false);
    expect(simulator.hp - before).toBeCloseTo(2 + simulator.stats.maxHp * 0.04);
    expect(simulator.gearEffectState.totals['stigmata']).toBe(1);
  });

  it('星火刷新四秒，只加速普攻的步進，並受 140 ms 上限約束', () => {
    const { simulator } = startRules(['spark'], 2, { testInitialSkills: ['bash'] });
    const id = simulator.spawnTestMonster({ defId: 'poring', x: 1550, y: 1200, hp: 5000 })!;
    const target = simulator.monstersById.get(id)!;
    const [basic, skill] = simulator.skills as [typeof simulator.skills[number], typeof simulator.skills[number]];
    basic.cooldownMs = basic.maxCooldownMs = 1000;
    skill.cooldownMs = 1000;
    simulator.addOrRefreshBuff('crit', 1, 10000);
    const hit = { monster: target, rawDamage: 25, skillId: basic.id, isBasic: true,
      fromX: 1200, fromY: 1200, element: 'neutral' };
    simulator.damageMonsterWithPipeline(hit);
    expect([basic.cooldownMs, skill.cooldownMs]).toEqual([1000, 1000]);
    expect(simulator.getBuffSnapshot().basicAttackRate).toBe(1.04);
    wait(simulator, 50);
    expect(basic.cooldownMs).toBeCloseTo(948);
    expect(skill.cooldownMs).toBe(950);
    basic.maxCooldownMs = 142;
    simulator.damageMonsterWithPipeline(hit);
    expect(simulator.gearEffectState.timers['spark']).toBe(4000);
    expect(simulator.getBuffSnapshot().basicAttackRate).toBe(1.04);
    wait(simulator, 50);
    expect(basic.cooldownMs).toBeCloseTo(948 - 50 * (142 / 140));
    basic.cooldownMs = skill.cooldownMs = 10000;
    wait(simulator, 3950);
    expect(simulator.getBuffSnapshot().basicAttackRate).toBeUndefined();
  });

  it('裂空子彈排除原目標，貫穿主彈續玩也只分裂一次', () => {
    const { simulator, settings } = startRules(['skyrend']);
    const first = simulator.spawnTestMonster({ defId: 'poring', x: 1300, y: 1200, hp: 5000 })!;
    simulator.spawnTestMonster({ defId: 'poring', x: 1500, y: 1200, hp: 5000 });
    simulator.spawnSkillProjectile({
      skillAtom: true, skillId: 'atk_bow', isBasic: true, x: 1300, y: 1200, vx: 100, vy: 0,
      radius: 10, ttlMs: 1000, pierce: 3, rawDamage: 100, element: 'neutral', fx: 'fx_atk_bow',
    });
    const primaryId = simulator.projectiles[0]!.id;
    simulator.updateProjectiles(0, 0, Infinity);
    const children = simulator.projectiles.filter(({ id }) => id !== primaryId);
    expect(children).toHaveLength(2);
    for (const child of children) {
      expect(child.rawDamage).toBe(30);
      expect([...child.hitIds]).toEqual([first]);
    }
    const resumed = new DefaultBattleSimulator();
    resumed.fromSnapshot(decodeRunSnapshot(encodeRunSnapshot(simulator.toSnapshot(0)))!, settings);
    const primary = resumed.projectiles.find(({ id }) => id === primaryId)!;
    expect([...primary.hitIds]).toEqual([first]);
    const originalHp = resumed.monstersById.get(first)!.hp;
    primary.x = 1500;
    resumed.updateProjectiles(0, 0, Infinity);
    expect(resumed.gearEffectState.totals['skyrend']).toBe(1);
    expect(resumed.monstersById.get(first)!.hp).toBe(originalHp);
  });

  it('版 2 霜棺讀取資料半徑，並且不設冷卻', () => {
    const { simulator } = startRules(['frost_coffin']);
    const center = simulator.spawnTestMonster({
      defId: 'poring', x: 1300, y: 1200, hp: 1000, statuses: { freezeMs: 1000 },
    })!;
    const near = simulator.spawnTestMonster({ defId: 'poring', x: 1390, y: 1200, hp: 5000 })!;
    // 將命中邊緣放在舊半徑與新半徑之間。
    const neighbor = simulator.monstersById.get(near)!;
    neighbor.x = 1390 + neighbor.radius;
    const far = simulator.spawnTestMonster({ defId: 'poring', x: 1500, y: 1200, hp: 5000 })!;
    simulator.killMonster(simulator.monstersById.get(center)!);
    expect(simulator.monstersById.get(near)!.hp).toBeLessThan(5000);
    expect(simulator.monstersById.get(far)!.hp).toBe(5000);
    expect(simulator.gearEffectState.cooldowns['frost_coffin']).toBeUndefined();
    expect(simulator.drainEvents()).toContainEqual(expect.objectContaining({ type: 'fx', fx: 'fx_frost_nova', radius: 100 }));
  });

  it.each([1, 2] as const)('霜棺版 %i 依當局規則處理同一步的冰凍擊殺', (rules) => {
    const { simulator } = startRules(['frost_coffin'], rules);
    /** 建立可被一次爆裂擊殺的怪物，保留最大生命供下一次爆裂計算。 */
    function spawn(x: number, frozen: boolean, defId = 'poring') {
      const id = simulator.spawnTestMonster({
        defId, x, y: 1200, hp: 1000,
        statuses: { freezeMs: frozen ? 1000 : 0 },
      })!;
      const monster = simulator.monstersById.get(id)!;
      monster.hp = 1;
      return monster;
    }

    const first = spawn(1300, true);
    const second = spawn(1375, true);
    const third = spawn(1450, true);
    const thawed = spawn(1525, false);
    const separate = spawn(1900, true, 'tide_pillar');
    simulator.scheduled.push({ delayMs: 0, fn: () => {
      simulator.killMonster(first);
      simulator.killMonster(first);
      simulator.killMonster(separate, true);
    } });
    simulator.step(1000 / 60, { moveX: 0, moveY: 0 });
    const events = simulator.drainEvents();
    const bursts = events.flatMap((event) => event.type === 'fx' && event.fx === 'fx_frost_nova' ? [event.x] : []);
    expect(bursts).toEqual(rules === 2 ? [1300, 1375, 1450, 1900] : [1300]);
    expect(second.dead).toBe(true);
    expect(third.dead).toBe(rules === 2);
    expect(thawed.dead).toBe(rules === 2);
    const deaths = events.flatMap((event) => event.type === 'monster_die' ? [event.monsterId] : []);
    expect(deaths).toHaveLength(rules === 2 ? 5 : 3);
    expect(new Set(deaths).size).toBe(deaths.length);
  });

  it('匠擊只計九次自然普攻，密集怪群的濺射不增加暴擊觸發次數', () => {
    const { simulator } = startRules(['artisan_strike', 'spark']);
    simulator.addOrRefreshBuff('crit', 1, 10000);
    for (let index = 0; index < 10; index++) {
      simulator.spawnTestMonster({
        defId: 'poring', x: 1260, y: 1180 + index * 5, hp: 10000, statuses: { stunMs: 10000 },
      });
    }
    for (let count = 1; count <= 9; count++) {
      simulator.skills[0]!.cooldownMs = 0;
      wait(simulator, 16);
      expect(simulator.gearEffectState.counters['artisan_strike']).toBe(count % 9);
      expect(simulator.gearEffectState.totals['spark']).toBe(count);
    }
    expect(simulator.gearEffectState.totals['artisan_strike']).toBe(1);
    expect(simulator.drainEvents().filter((event) => event.type === 'fx' && event.fx === 'fx_bash_hit')).toHaveLength(1);
  });

  it('匠擊在弓箭原子的發射與續玩間保留一次性記號', () => {
    const { simulator, settings } = startRules(['artisan_strike']);
    const [weapon] = settings.stash.inventory;
    const archer = { ...settings.character, job: 'archer' as const };
    const rangedConfig = { ...settings, character: archer, stash: normalizeAccountStash({
      inventory: [{ ...weapon!, itemId: 1702 }],
    }) };
    simulator.init(rangedConfig);
    simulator.gearEffectState.counters['artisan_strike'] = 8;
    const target = simulator.spawnTestMonster({ defId: 'poring', x: 1440, y: 1200, hp: 5000 })!;
    simulator.spawnTestMonster({ defId: 'poring', x: 1460, y: 1240, hp: 5000 });
    simulator.skills[0]!.cooldownMs = 0;
    wait(simulator, 50);
    expect(simulator.gearEffectState.counters['artisan_strike']).toBe(0);
    expect(simulator.gearEffectState.totals['artisan_strike']).toBeUndefined();
    expect(simulator.projectiles[0]?.hitContext?.artisanStrikeRadiusFactor).toBe(1.25);

    const resumed = new DefaultBattleSimulator();
    resumed.fromSnapshot(decodeRunSnapshot(encodeRunSnapshot(simulator.toSnapshot(0)))!, rangedConfig);
    const projectile = resumed.projectiles[0]!;
    expect(projectile.hitContext?.artisanStrikeRadiusFactor).toBe(1.25);
    projectile.x = resumed.monstersById.get(target)!.x;
    projectile.y = resumed.monstersById.get(target)!.y;
    resumed.updateProjectiles(0, 0, Infinity);
    expect(resumed.gearEffectState.totals['artisan_strike']).toBe(1);
  });

  it('新版囤積第六顆生效，五顆就緒進度可續玩', () => {
    const { simulator, settings } = startRules(['hoard']);
    simulator.expNext = Number.MAX_SAFE_INTEGER;
    /** 將指定價值的結晶送進正式拾取流程。 */
    function gem(id: number) {
      return { id, kind: 'gem' as const, x: 1200, y: 1200, value: 10, magnetizing: false, vacuum: false, dead: false };
    }
    for (let id = 1; id <= 5; id++) simulator.collectPickup(gem(id));
    expect(simulator.exp).toBe(50);
    expect(simulator.gearEffectState.counters['hoard']).toBe(5);
    const saved = decodeRunSnapshot(encodeRunSnapshot(simulator.toSnapshot(0)))!;
    const resumed = new DefaultBattleSimulator();
    resumed.fromSnapshot(saved, { ...settings, gearEffectRules: 1 });
    resumed.collectPickup(gem(6));
    expect(resumed.exp).toBe(69);
    expect(resumed.gearEffectState.counters['hoard']).toBe(0);
    expect(resumed.gearEffectState.totals['hoard']).toBe(1);
  });
});
