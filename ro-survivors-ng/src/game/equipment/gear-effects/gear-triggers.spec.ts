import { describe, expect, it, vi } from 'vitest';
import { createMulberry32 } from '@engine';
import { canCardFitGearSlot, getCardById, scoreCard } from '../../cards/card.rules';
import { orcDamageFactor } from '../../cards/regional-effects';
import { collectCardBonusTexts } from '../../cards/card-text';
import { DEFAULT_CHARACTER_LOOK, createCharacter } from '../../characters/character.rules';
import { initialStats } from '../../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../../difficulty/difficulty.catalog';
import { type GearInstance, normalizeAccountStash } from '../../inventory/account-stash';
import type { BattleInitConfig } from '../../runtime/battle-init';
import { DefaultBattleSimulator } from '../../runtime/battle-simulator';
import { decodeRunSnapshot, encodeRunSnapshot } from '../../saves/run-session/snapshot-codec';
import * as equipment from '../equipment.rules';
import { computeGearInstanceScore } from '../stats/gear-score';
import { createGearEffectState } from './gear-effect-state';
import { tickGearEffectState } from './gear-effect-runtime';
import { collectBattleTriggers, collectGearTriggers, dispatchGearTriggers } from './gear-triggers';
import { TriggerEvent } from './trigger-event';
import { triggerSchema } from './trigger-schema';
import { triggerSkillValues } from './trigger-skill';

const shoes: GearInstance = {
  uid: 'boots', itemId: 2404, quality: 8, refine: 0, tier: 1, ilvl: 15, affixes: [], cards: [4168],
};

/** 讓沒有隕石術的劍士只穿一件帶卡鞋子，隔離技能欄及掉落造成的干擾。 */
function start(overrides: Partial<BattleInitConfig> = {}) {
  const hero = createCharacter(
    { name: 'Hero', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'hero', createdAt: 1, characters: [] },
  );
  const config: BattleInitConfig = {
    character: { ...hero, equipped: { shoes: shoes.uid } },
    stash: normalizeAccountStash({ inventory: [shoes] }),
    stageId: 'prontera', difficulty: DEFAULT_DIFFICULTY, activePerks: [],
    mapBounds: { width: 2400, height: 2400, spawnX: 1200, spawnY: 1200, isWalkable: () => true },
    isStory: true, rng: () => 0, seed: 59, ...overrides,
  };
  const sim = new DefaultBattleSimulator();
  sim.init(config);
  sim.drainEvents();
  return { sim, config };
}

/** 只擷取仍在等待的隕石，排除普通攻擊與命中音效。 */
function meteors(sim: DefaultBattleSimulator) {
  return sim.scheduled.flatMap(item => 'atom' in item && item.atom.kind === 'areaHit' &&
    item.atom.source.skillId === 'meteor_storm' ? [item.atom] : []);
}

describe('黑暗之王卡片與共用裝備觸發', () => {
  it('卡片說明、鑲嵌、隕石曲線與騎士配裝分數一致', () => {
    const card = getCardById(4168)!;
    expect(collectCardBonusTexts(card)).toEqual(['card.4168.effect.1']);
    expect(canCardFitGearSlot(4168, 'shoes')).toBe(true);
    expect(canCardFitGearSlot(4168, 'weapon')).toBe(false);
    const trigger = triggerSchema.parse(card.bonuses[0]!.trigger);
    expect(trigger).toEqual({ event: 'OnHurt', chance: 0.1, skill: 'meteor_storm', level: 5, cooldownMs: 0 });
    expect(triggerSkillValues(trigger)).toMatchObject({ damage: 34, hits: 6, spread: 161.2, radius: 62 });
    expect(scoreCard(4168, 'knight')).toBe(28);
    expect(computeGearInstanceScore(shoes, 'knight') -
      computeGearInstanceScore({ ...shoes, cards: [null] }, 'knight')).toBe(28);
    for (const bad of [{ event: 'Cast' }, { level: 0 }, { chance: 1.1 }, { cooldownMs: -1 }, { skill: 'unknown' }]) {
      expect(triggerSchema.safeParse({ ...trigger, ...bad }).success).toBe(false);
    }
  });

  it('裝備本身可指定其他地面技能，和插卡效果依各自的事件發動', () => {
    const original = equipment.getEquipmentById;
    const def = original(shoes.itemId)!;
    const trigger = triggerSchema.parse({
      event: 'OnHit', skill: 'heavens_drive', level: 1, chance: 1, cooldownMs: 1000,
    });
    const mock = vi.spyOn(equipment, 'getEquipmentById').mockImplementation(id =>
      id === shoes.itemId ? { ...def, bonuses: [{ effects: [], trigger, text: 'skill.heavensDrive.name' }] } : original(id));
    try {
      const { sim, config } = start();
      const targetId = sim.spawnTestMonster({ defId: 'poring', x: 1380, y: 1200, hp: 5000 })!;
      const monster = sim.monstersById.get(targetId)!;
      const hit = { monster, rawDamage: 5, skillId: sim.skills[0]!.id,
        isBasic: true, fromX: 1200, fromY: 1200, element: 'neutral' };
      sim.damageMonsterWithPipeline(hit);
      sim.damageMonsterWithPipeline(hit);
      expect(sim.scheduled.filter(item => 'atom' in item && item.atom.kind === 'areaHit' &&
        item.atom.source.skillId === 'heavens_drive')).toHaveLength(5);
      expect(meteors(sim)).toHaveLength(0);
      sim.hurtPlayer(10, monster, true);
      expect(meteors(sim)).toHaveLength(6);
      const saved = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(0)))!;
      const restored = new DefaultBattleSimulator();
      restored.fromSnapshot(saved, config);
      expect(Object.values(restored.gearEffectState.cooldowns)).toEqual([1000]);
      const target = restored.monstersById.get(targetId)!;
      restored.damageMonsterWithPipeline({ ...hit, monster: target });
      expect(Object.values(restored.gearEffectState.totals)).toEqual([1, 1]);
    } finally {
      mock.mockRestore();
    }
  });

  it('同一效果疊加後只抽一次，冷卻和事件不符時保留亂數序列', () => {
    const group = collectGearTriggers([{ ...shoes, cards: [4168, 4168] }], false)[0]!;
    expect(group.chance).toBe(0.2);
    expect(collectGearTriggers([{ ...shoes, cards: Array(10).fill(4168) }], false)[0]?.chance).toBe(1);
    expect(collectGearTriggers([{ ...shoes, itemId: 1104 }], false)).toEqual([]);
    const state = createGearEffectState();
    const roll = vi.fn(() => 0.199);
    const cast = vi.fn();
    const triggers = [{ ...group, cooldownMs: 200 }];
    dispatchGearTriggers(triggers, TriggerEvent.OnHit, state, roll, cast);
    dispatchGearTriggers(triggers, TriggerEvent.OnHurt, state, roll, cast);
    tickGearEffectState(state, 199, 0);
    dispatchGearTriggers(triggers, TriggerEvent.OnHurt, state, roll, cast);
    expect(roll).toHaveBeenCalledTimes(1);
    tickGearEffectState(state, 1, 0);
    dispatchGearTriggers(triggers, TriggerEvent.OnHurt, state, roll, cast);
    expect(cast).toHaveBeenCalledTimes(2);
    dispatchGearTriggers(triggers, TriggerEvent.OnHurt, createGearEffectState(), () => 0.2, cast);
    expect(cast).toHaveBeenCalledTimes(2);
  });

  it('實際受傷後對攻擊者施放六波隕石，無來源時改用自身位置，不占技能欄', () => {
    const { sim } = start();
    const attackerId = sim.spawnTestMonster({ defId: 'poring', x: 1470, y: 1210, hp: 5000 })!;
    const attacker = sim.monstersById.get(attackerId)!;
    const slots = JSON.stringify(sim.skills);
    sim.hurtPlayer(10, attacker, true);
    expect(meteors(sim)).toHaveLength(6);
    const first = meteors(sim)[0]!;
    expect(first.source).toMatchObject({ fromX: attacker.x, fromY: attacker.y,
      hitContext: { suppressEquipmentProcs: true }, hitFlags: { stun: 1.2 } });
    expect(first.source.hitFlags['stunChance']).toBeCloseTo(0.3);
    sim.hurtPlayer(10, undefined, true);
    expect(meteors(sim)).toHaveLength(12);
    expect(meteors(sim)[6]!.source.fromX).toBe(sim.playerX);
    expect(JSON.stringify(sim.skills)).toBe(slots);
  });

  it('護盾全吸收、致命傷與舊局都不施放', () => {
    const { sim } = start();
    sim.shield = 100;
    sim.hurtPlayer(10, undefined, false);
    expect(meteors(sim)).toHaveLength(0);
    sim.hurtPlayer(999999, undefined, true);
    expect(meteors(sim)).toHaveLength(0);
    const old = start({ gearEffectRules: false }).sim;
    old.hurtPlayer(10, undefined, true);
    expect(meteors(old)).toHaveLength(0);
  });

  it('命中與擊殺各可觸發，延遲隕石擊殺第二個目標不再連鎖', () => {
    const { sim } = start();
    const trigger = sim.gearTriggers[0]!;
    sim.gearTriggers = [TriggerEvent.OnHit, TriggerEvent.OnKill].map(event =>
      ({ ...trigger, event, key: event, chance: 1 }));
    const targetId = sim.spawnTestMonster({ defId: 'poring', x: 1440, y: 1200, hp: 1 })!;
    const target = sim.monstersById.get(targetId)!;
    const nextId = sim.spawnTestMonster({ defId: 'poring', x: 1440, y: 1200, hp: 1 })!;
    const next = sim.monstersById.get(nextId)!;
    for (const skill of sim.skills) skill.cooldownMs = 10000;
    sim.damageMonsterWithPipeline({ monster: target, rawDamage: 300, skillId: sim.skills[0]!.id,
      isBasic: true, fromX: 1200, fromY: 1200, element: 'neutral' });
    expect(meteors(sim)).toHaveLength(12);
    for (let i = 0; i < 8; i++) sim.step(50, { moveX: 0, moveY: 0 });
    expect(next.dead).toBe(true);
    expect(sim.gearEffectState.totals).toEqual({ OnHit: 1, OnKill: 1 });
  });

  it('尚未觸發時續玩也保留下一次機率判定，背包內未穿戴的卡片無效', () => {
    const { sim, config } = start({ rng: createMulberry32(59) });
    const withoutShoes = { ...config, character: { ...config.character, equipped: {} } };
    expect(start(withoutShoes).sim.gearTriggers).toHaveLength(0);
    const saved = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(0)))!;
    const resumed = new DefaultBattleSimulator();
    resumed.fromSnapshot(saved, { ...withoutShoes, rng: createMulberry32(99) });
    expect(resumed.gearTriggers).toHaveLength(1);
    const rolls = (battle: DefaultBattleSimulator) => Array.from({ length: 32 }, () => {
      const before = meteors(battle).length;
      battle.hurtPlayer(1, undefined, true);
      return meteors(battle).length - before;
    });
    const sequence = rolls(sim);
    expect(sequence).toContain(0);
    expect(sequence).toContain(6);
    expect(rolls(resumed)).toEqual(sequence);
  });

  it('固定種子及續玩維持隕石位置、觸發次數與原本的配裝', () => {
    const { sim, config } = start({ rng: createMulberry32(59) });
    for (let i = 0; i < 60 && !meteors(sim).length; i++) sim.hurtPlayer(1, undefined, true);
    expect(meteors(sim)).toHaveLength(6);
    const saved = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(0)))!;
    const restored = new DefaultBattleSimulator();
    restored.fromSnapshot(saved, { ...config, rng: createMulberry32(99),
      character: { ...config.character, equipped: {} } });
    expect(restored.gearTriggers).toEqual(sim.gearTriggers);
    expect(restored.gearEffectState).toEqual(sim.gearEffectState);
    expect(meteors(restored)).toEqual(meteors(sim));
    const trace = (battle: DefaultBattleSimulator) => {
      battle.drainEvents();
      for (let i = 0; i < 40; i++) battle.step(50, { moveX: 0, moveY: 0 });
      return battle.drainEvents().filter(event => event.type === 'fx' && event.fx === 'fx_meteor_storm');
    };
    const original = trace(sim);
    expect(original).toHaveLength(6);
    expect(trace(restored)).toEqual(original);
  });
});

describe('獸人村與迷宮森林卡片', () => {
  /** 由裝備欄套用卡片，避免測試繞過正式的屬性換算。 */
  function equip(rng: () => number) {
    const { config } = start();
    const inventory = [
      { ...shoes, uid: 'blade', itemId: 1104, cards: [4255, 4115] },
      { ...shoes, uid: 'guard', itemId: 2104, cards: [4322] },
      { ...shoes, uid: 'coat', itemId: 2301, cards: [4301] },
    ];
    return start({ character: { ...config.character, equipped: { weapon: 'blade', shield: 'guard', armor: 'coat' } },
      stash: normalizeAccountStash({ inventory }), rng });
  }

  it('獸人女戰士卡依魔物識別碼增傷，排除英雄、酋長與其他人形魔物', () => {
    const { sim } = equip(() => 0.5);
    const bonus = sim.derived.ext['orcDamage'];
    for (const id of ['orc_warrior', 'orc_lady', 'orc_archer', 'orc_baby', 'orc_skeleton', 'high_orc']) {
      expect(orcDamageFactor(id, bonus)).toBe(1.3);
    }
    for (const id of ['orc_hero', 'orc_lord', 'goblin_leader']) expect(orcDamageFactor(id, bonus)).toBe(1);
  });

  it('獵蠅的吸血額度每秒更新，續玩時不重置', () => {
    const { sim, config } = equip(() => 0);
    expect(sim.derived.ext).toMatchObject({ orcDamage: 0.3, hunterFlyChance: 0.02 });
    const target = sim.spawnTestMonster({ defId: 'orc_warrior', x: 1300, y: 1200, hp: 50000 })!;
    const monster = sim.monstersById.get(target)!;
    sim.hp = Math.floor(sim.stats.maxHp / 2);
    const hp = sim.hp;
    const hit = { monster, rawDamage: 3000, skillId: sim.skills[0]!.id,
      isBasic: true, fromX: 1200, fromY: 1200, element: 'neutral' as const };
    sim.damageMonsterWithPipeline(hit);
    expect(sim.hp).toBeGreaterThan(hp);
    expect(sim.hp - hp).toBeLessThanOrEqual(Math.ceil(sim.stats.maxHp * 0.03));
    const saved = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(0)))!;
    expect(saved.gearEffectState).toMatchObject({ cooldowns: { hunterFly: 1000 } });
    const restored = new DefaultBattleSimulator();
    restored.fromSnapshot(saved, config);
    expect(restored.gearEffectState.cooldowns['hunterFly']).toBe(1000);
    const healed = sim.hp;
    sim.damageMonsterWithPipeline(hit);
    expect(sim.hp).toBe(healed);
    tickGearEffectState(sim.gearEffectState, 1000, 0);
    sim.damageMonsterWithPipeline(hit);
    expect(sim.hp).toBeGreaterThan(healed);
  });

  it('近戰反射與流血各自觸發，遠距攻擊只會觸發流血，真實傷害不觸發兩者', () => {
    for (const [melee, trueDamage] of [[true, false], [false, false], [true, true]] as const) {
      const { sim } = equip(() => 0.09);
      const id = sim.spawnTestMonster({ defId: 'poring', x: 1202, y: 1200, hp: 10000 })!;
      const monster = sim.monstersById.get(id)!;
      const hp = monster.hp;
      expect(sim.hurtPlayer(25, monster, trueDamage, undefined, { melee })).toBe(true);
      expect(monster.hp < hp).toBe(melee && !trueDamage);
      expect(monster.statuses.bleedMs).toBe(trueDamage ? 0 : 3000);
    }
  });
});

it('血腥騎士卡在命中處獨立施放，四個主動技能與普攻維持原狀', () => {
  const { config } = start();
  const weapon = { uid: 'sword', itemId: 1104, cards: [99001] };
  const sim = new DefaultBattleSimulator();
  sim.init({ ...config, character: { ...config.character, equipped: { weapon: weapon.uid } },
    stash: normalizeAccountStash({ inventory: [weapon] }),
    testInitialSkills: ['bash', 'magnum', 'firebolt', 'coldbolt'] });
  const initial = sim.skills.map(slot => slot.id);
  expect(initial).toHaveLength(5);
  expect(sim.gearTriggers[0]).toMatchObject({ chance: 0.08, level: 5, cooldownMs: 250 });
  const targetId = sim.spawnTestMonster({ defId: 'poring', x: 1380, y: 1200, hp: 5000 })!;
  const monster = sim.monstersById.get(targetId)!;
  const hit = { monster, rawDamage: 5, skillId: initial[0]!, isBasic: true, fromX: 1200, fromY: 1200, element: 'neutral' };
  sim.damageMonsterWithPipeline(hit);
  sim.damageMonsterWithPipeline(hit);
  expect(meteors(sim)).toHaveLength(6);
  expect(meteors(sim)[0]!.source.fromX).toBe(1380);
  tickGearEffectState(sim.gearEffectState, 250, 0);
  sim.damageMonsterWithPipeline(hit);
  expect(meteors(sim)).toHaveLength(12);
  expect(sim.skills.map(slot => slot.id)).toEqual(initial);
});

it('法師套卡只放大卡片觸發，缺少部位時恢復原機率', () => {
  const gear = [
    { uid: 'a', itemId: 1104, cards: [99001, 4025] },
    { uid: 'b', itemId: 2502, cards: [4071] },
    { uid: 'c', itemId: 2603, cards: [99002] },
  ];
  const { gearTriggers, cardProcs } = collectBattleTriggers(gear, true);
  expect(gearTriggers.find(rule => rule.skill === 'meteor_storm')).toMatchObject({ chance: 0.12, inheritLevel: true });
  const quake = gearTriggers.find(rule => rule.skill === 'heavens_drive')!;
  expect(quake).toMatchObject({ event: 'OnKill', inheritLevel: true });
  expect(quake.chance).toBeCloseTo(0.225);
  expect(cardProcs.find(proc => proc.kind === 'shock')?.chance).toBe(0.18);
  expect(collectGearTriggers(gear.slice(0, 2), true)[0]?.chance).toBe(0.08);
  expect(collectGearTriggers([{ ...gear[0]!, cards: [99001, 4025, 4071, 99002] }], true)[0]?.chance).toBe(0.08);
});

it('套卡以觸發當下最高主動等級施法，不採用普攻等級或預先加入技能池', () => {
  const { config } = start();
  const sim = new DefaultBattleSimulator();
  const inventory = [
    { uid: 'a', itemId: 1104, cards: [99001, 4025] },
    { uid: 'b', itemId: 2502, cards: [4071] },
    { uid: 'c', itemId: 2603, cards: [99002] },
  ];
  sim.init({ ...config, character: { ...config.character, equipped: { weapon: 'a', garment: 'b', acc1: 'c' } },
    stash: normalizeAccountStash({ inventory }), testInitialSkills: ['bash', 'magnum', 'firebolt', 'coldbolt'] });
  sim.skills[0]!.level = 10;
  sim.skills[2]!.level = 3;
  const id = sim.spawnTestMonster({ defId: 'poring', x: 1380, y: 1200, hp: 5000 })!;
  sim.damageMonsterWithPipeline({ monster: sim.monstersById.get(id)!, rawDamage: 5, skillId: 'bash',
    isBasic: false, fromX: 1200, fromY: 1200, element: 'neutral' });
  expect(meteors(sim)).toHaveLength(triggerSkillValues({ ...sim.gearTriggers[0]!, level: 3 }).hits);
  expect(sim.getSkillTooltipStats('meteor_storm')).toBeUndefined();
});

describe('魔物卡片的戰鬥事件', () => {
  /** 從穿戴欄讀取各部位卡片，固定亂數使首次有效判定必定成功。 */
  function equip(weapon: number[], armor: number[] = [], garment: number[] = []) {
    const { config } = start();
    const inventory = [
      { ...shoes, uid: 'blade', itemId: 1104, cards: weapon },
      { ...shoes, uid: 'coat', itemId: 2301, cards: armor },
      { ...shoes, uid: 'cloak', itemId: 2502, cards: garment },
    ];
    return start({ character: { ...config.character, equipped: { weapon: 'blade', armor: 'coat', garment: 'cloak' } },
      stash: normalizeAccountStash({ inventory }) });
  }

  /** 在玩家右方放置指定生命值的測試敵人，用於判定半徑與追擊擊殺。 */
  function target(sim: DefaultBattleSimulator, x: number, hp = 5000, tier: 'normal' | 'mini' | 'mvp' = 'normal') {
    const id = sim.spawnTestMonster({ defId: 'poring', x, y: 1200, tier, hp })!;
    return sim.monstersById.get(id)!;
  }

  /** 經過正式傷害流程，模擬普攻或禁止連鎖的追加命中。 */
  function hit(sim: DefaultBattleSimulator, options: { suppressEquipmentProcs?: true } = {}) {
    sim.damageMonsterWithPipeline({
      monster: target(sim, 1500), rawDamage: 5, skillId: sim.skills[0]!.id, isBasic: true,
      fromX: sim.playerX, fromY: sim.playerY, element: 'neutral', hitContext: options,
    });
  }

  it('同卡共用一次判定與冷卻，機率最多百分之百，錯誤部位及舊局不生效', () => {
    const { sim, config } = equip([4019, 4019, 4001]);
    expect(sim.cardProcs).toHaveLength(1);
    expect(sim.cardProcs[0]).toMatchObject({ kind: 'burst', chance: 0.3 });
    expect(collectBattleTriggers([{ ...shoes, itemId: 1104, cards: Array(10).fill(4019) }], false)
      .cardProcs[0]!.chance).toBe(1);
    expect(start({ ...config, gearEffectRules: 1 }).sim.cardProcs).toEqual([]);
    expect(start({ ...config, character: { ...config.character, equipped: {} } }).sim.cardProcs).toEqual([]);
    const roll = vi.fn(() => 0.299);
    const proc = vi.fn();
    for (const elapsed of [0, 2999, 1]) {
      tickGearEffectState(sim.gearEffectState, elapsed, 0);
      dispatchGearTriggers(sim.cardProcs, TriggerEvent.OnHit, sim.gearEffectState, roll, proc);
    }
    expect(roll).toHaveBeenCalledTimes(2);
    expect(proc).toHaveBeenCalledTimes(2);
  });

  it('追擊按較高攻擊力結算，範圍邊界可受擊，追加傷害與擊殺不再連鎖', () => {
    const { sim } = equip([4019], [], [4009]);
    const near = target(sim, 1620);
    const far = target(sim, 1621);
    const victim = target(sim, 1450, 1);
    sim.gearEffectIds = ['frost_coffin'];
    victim.statuses.freezeMs = 1000;
    hit(sim, { suppressEquipmentProcs: true });
    expect(sim.gearEffectState.totals).toEqual({});
    hit(sim);
    expect(near.hp).toBe(5000 - Math.round(Math.max(sim.stats.atk, sim.stats.matk) * 1.35));
    expect(far.hp).toBe(5000);
    expect(victim.dead).toBe(true);
    expect(sim.getBuffSnapshot().speed).toBe(0);
    expect(Object.values(sim.gearEffectState.totals)).toEqual([1]);
  });

  it('範圍追擊只打離落點最近的四名目標，與生成順序無關', () => {
    const { sim } = equip([4019]);
    const others = [100, 90, 30, 20, 10].map(offset => target(sim, 1500 + offset));
    hit(sim);
    // hit 會在落點建立一名直接命中的敵人，追擊另有三個名額。
    expect(others.map(mob => mob.hp < 5000)).toEqual([false, false, true, true, true]);
  });

  it('緩速與暈眩不覆蓋較強控場，首領只承受半程緩速', () => {
    const { sim } = equip([4030, 4035]);
    const normal = target(sim, 1470);
    const stronger = target(sim, 1480);
    Object.assign(stronger.statuses, { slowMs: 4000, slowFactor: 0.65, stunMs: 1500 });
    const bosses = [target(sim, 1460, 5000, 'mini'), target(sim, 1450, 5000, 'mvp')];
    hit(sim);
    expect(normal.statuses).toMatchObject({ slowMs: 1600, slowFactor: 0.5, stunMs: 600 });
    expect(stronger.statuses).toMatchObject({ slowMs: 4000, slowFactor: 0.65, stunMs: 1500 });
    for (const boss of bosses) expect(boss.statuses).toMatchObject({ slowMs: 800, slowFactor: 0.5, stunMs: 0 });
  });

  it('全額吸收或致命傷不觸發，實際扣血才回復生命與補盾，既有護盾不相加', () => {
    const { sim } = equip([], [4001, 4002, 4003]);
    sim.shield = 100;
    sim.hurtPlayer(10, undefined, false);
    expect(sim.gearEffectState.totals).toEqual({});
    sim.shield = 0;
    sim.hp = sim.stats.maxHp / 2;
    const before = sim.hp;
    sim.hurtPlayer(10, undefined, true);
    expect(sim.hp).toBeCloseTo(before - 10 + sim.stats.maxHp * 0.05);
    expect(sim.shield).toBe(Math.round(sim.stats.maxHp * 0.1));
    expect(Object.values(sim.gearEffectState.totals)).toEqual([1, 1, 1]);
    const fatal = equip([], [4001, 4002]).sim;
    fatal.hurtPlayer(999999, undefined, true);
    expect(fatal.gearEffectState.totals).toEqual({});
  });

  it('只縮短主動技能的剩餘冷卻，保留普攻與原始冷卻時間', () => {
    const { config } = equip([4023]);
    const { sim } = start({ ...config, testInitialSkills: ['bash', 'magnum'] });
    for (const slot of sim.skills) slot.cooldownMs = slot.id === 'bash' ? 200 : 1000;
    const initial = sim.skills.map(slot => slot.maxCooldownMs);
    hit(sim);
    expect(sim.skills.map(slot => slot.cooldownMs)).toEqual([1000, 0, 400]);
    expect(sim.skills.map(slot => slot.maxCooldownMs)).toEqual(initial);
  });

  it('一般關卡續玩沿用原配裝、護盾、加速與剩餘冷卻，加速於三秒後失效', () => {
    const { sim, config } = equip([], [4001], [4009]);
    sim.hurtPlayer(10, undefined, true);
    sim.killMonster(target(sim, 1440));
    expect(sim.getBuffSnapshot().speed).toBeCloseTo(0.22);
    tickGearEffectState(sim.gearEffectState, 500, 0);
    sim.tickBuffs(500);
    const saved = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(0)))!;
    const resumed = new DefaultBattleSimulator();
    resumed.fromSnapshot(saved, { ...config, character: { ...config.character, equipped: {} } });
    expect(resumed.cardProcs).toEqual(sim.cardProcs);
    expect(resumed.shield).toBeGreaterThan(0);
    expect(resumed.shield).toBe(sim.shield);
    expect(resumed.gearEffectState).toEqual(sim.gearEffectState);
    resumed.tickBuffs(2499);
    expect(resumed.getBuffSnapshot().speed).toBeCloseTo(0.22);
    resumed.tickBuffs(1);
    expect(resumed.getBuffSnapshot().speed).toBe(0);
  });
});
