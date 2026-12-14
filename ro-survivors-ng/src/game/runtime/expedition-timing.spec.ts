import { describe, expect, it } from 'vitest';
import { ExpeditionEvents, type ExpeditionEvent } from './expedition-events';
import { weaponTiming } from '../combat/attack-speed';
import { activeTiming } from '../combat/cast-time';
import type { ExpeditionRecord } from '../saves/run-session';
import { createEmptyMonsterStatuses, tickMonsterStatuses } from '../combat/damage-pipeline';
import { legacyExpedition } from '../testing/legacy-expedition';
import { DefaultBattleSimulator } from './battle-simulator';
import { createRuntimeSkillSlot, tickSkillSlot, expeditionTiming } from '../skills/skill-executor';
import { expeditionClocks, stepExpeditionClocks } from './expedition-timing';

/** 每個樣本都有獨立普攻及四個主動技能，避免讀寫真實存檔。 */
function battleSample(): NonNullable<ExpeditionRecord['battle']> {
  const empty = { castMs: 0, actionMs: 0, cooldownMs: 0 };
  return {
    rules: 2, id: 'test', stage: 'prontera', rng: 1, weights: {}, level: 1, hp: 100, elapsedMs: 0, kills: 0,
    events: [], items: [], basic: { ...empty, id: 'atk_rod' },
    skills: ['firebolt', 'double_strafe', 'meteor_storm', 'sonic_blow'].map(id => ({ ...empty, id, level: 1, upgrades: {} })),
  };
}

describe('出征三段計時', () => {
  it.each([[150, 1000, 0], [190, 200, 0], [193, 140, 0], [195, 140, 0.24], [200, 140, 0.84]])(
    '原始 ASPD %i 的間隔與溢出', (aspd, ms, bonus) => {
      const timing = weaponTiming({ agi: 0, baseAspd: aspd });
      expect(timing.intervalMs).toBe(ms);
      expect(timing.bonus).toBeCloseTo(bonus);
    });

  it('敏捷先開根號，超過 195 後百分比加速不會降低攻速', () => {
    expect(weaponTiming({ agi: 25, percent: 0.5, flat: 1 }).rawAspd).toBe(180);
    expect(weaponTiming({ agi: 400, percent: 1 }).rawAspd).toBe(202);
  });

  it('區分詠唱分母與固定動作，冷卻最多減免 100%，拒絕零間隔', () => {
    const stats = { dex: 90, int: 20, cdr: 2 };
    expect(expeditionTiming('firebolt', stats)).toMatchObject({ castMs: 0, intervalMs: 1000 });
    expect(expeditionTiming('meteor_storm', stats).intervalMs).toBeCloseTo(700);
    expect(expeditionTiming('bash', stats)).toMatchObject({ actionMs: 300, cooldownMs: 0 });
    expect(() => activeTiming({ castMs: 0, actionMs: 0, cooldownMs: 10 }, 'area', stats)).toThrow();
  });

  it('四招的出手時間、次數與每次增傷均不受普攻速度影響', () => {
    const run = (flat: number) => {
      const slots = expeditionClocks(battleSample(), { weapon: { agi: 0, flat }, active: { dex: 0, int: 0 } }, 'new');
      const hits: [string, number, number][] = [];
      let attacks = 0;
      stepExpeditionClocks(slots, 15000, (slot, offset) => {
        if (slot.basic) attacks++;
        else hits.push([slot.clock.id, offset, slot.attackBonus]);
        return true;
      });
      return { hits, attacks };
    };
    const slow = run(0);
    expect(slow.hits).toHaveLength(22);
    expect(slow.attacks).toBe(15);
    expect(run(45)).toEqual({ hits: slow.hits, attacks: 107 });
  });

  it('續玩保留剩餘動作與冷卻，無目標時不重跑全程', () => {
    const battle = battleSample();
    const input = { weapon: { agi: 0 }, active: { dex: 0, int: 0 } };
    const slots = expeditionClocks(battle, input, 'new');
    stepExpeditionClocks(slots, 1600, slot => slot.basic);
    const copy: typeof battle = JSON.parse(JSON.stringify(battle));
    const resumed = expeditionClocks(copy, input, 'resume');
    expect(copy.skills[0].retryMs).toBe(150);
    expect(copy.skills[2]).toMatchObject({ castMs: 0, actionMs: 0, cooldownMs: 5900 });
    const hits: number[] = [];
    stepExpeditionClocks(resumed, 151, (_, offset) => { hits.push(offset); return true; });
    expect(hits).toEqual([150, 150]);
  });
});

describe('單局事件排程', () => {
  const input = { weapon: { agi: 0 }, active: { dex: 100, int: 0 } };

  it.each([[1, 1], [7, 2]])('種子 %i 在 135% 時追加 %i 次，複製不再抽取', (seed, count) => {
    const battle = battleSample();
    battle.rng = seed;
    battle.skills.length = 1;
    const slots = expeditionClocks(battle, input, 'new');
    const engine = new ExpeditionEvents(battle);
    const events: ExpeditionEvent[] = [];
    engine.step(slots, 1300, { chance: () => 1.35, release: e => { events.push(e); return true; } });
    expect(events.filter(e => e.source === 'copy').map(e => e.atMs)).toEqual(count === 1 ? [1060] : [1060, 1120]);
    expect(events.filter(e => e.source === 'original')).toHaveLength(2);
  });

  it('複製可觸發聯動。延遲命中維持深度，續玩不重抽也不重設內冷', () => {
    const battle = battleSample();
    battle.skills.length = 1;
    const slots = expeditionClocks(battle, input, 'new');
    const engine = new ExpeditionEvents(battle);
    const card = { id: 'test', skill: 'meteor_storm', source: 'card', cardCooldownMs: 250 } as const;
    const talent = { id: 'test', skill: 'firebolt', source: 'talent' } as const;
    const received: ExpeditionEvent[] = [];
    engine.step(slots, 1070, { chance: () => 5, release: e => {
      if (e.source === 'copy') {
        expect(engine.trigger(e, card)).toBe(true);
        expect(engine.trigger(e, talent)).toBe(true);
      }
      if (e.source === 'card') engine.delayHit(e, 4, 400);
      return true;
    } });
    expect(battle.triggerReadyAt).toEqual({ 'card:test': 1310, 'talent:test': 1260 });
    const saved: typeof battle = JSON.parse(JSON.stringify(battle));
    const resumed = new ExpeditionEvents(saved);
    const rng = saved.rng;
    resumed.step(expeditionClocks(saved, input, 'resume'), 500, { chance: () => 1, release: e => {
      received.push(e);
      expect(resumed.trigger(e, card)).toBe(false);
      return true;
    } });
    expect(received.map(e => e.atMs)).toEqual([1120, 1180, 1460]);
    expect(received[2]).toMatchObject({ targetId: 4, source: 'card', depth: 1, kind: 'hit' });
    expect(saved.rng).toBe(rng);
  });

  it.each(['heal', 'shadowstep'])('光環或位移 %s 不產生複製', id => {
    const battle = battleSample();
    battle.skills.length = 1;
    battle.skills[0].id = id;
    const slots = expeditionClocks(battle, input, 'new');
    const engine = new ExpeditionEvents(battle);
    const hits: string[] = [];
    engine.step(slots, slots[1].timing.intervalMs + 200, {
      chance: () => 3, release: e => { if (e.skill === id) hits.push(e.source); return true; },
    });
    expect(hits).toEqual(['original']);
  });

  it('無目標延後 150 ms，只在成功施放時決定追加次數', () => {
    const battle = battleSample();
    battle.skills.length = 1;
    const slots = expeditionClocks(battle, input, 'new');
    const engine = new ExpeditionEvents(battle);
    engine.step(slots, 1000, { chance: () => 2, release: () => false });
    expect(battle.rng).toBe(1);
    expect(battle.events).toEqual([]);
    engine.step(slots, 150, { chance: () => 2, release: () => true });
    expect(battle.events.map(e => e.atMs)).toEqual([1210, 1270]);
  });
});

it('暗影天啟轉換隕石標籤，複製命中消耗十層，內冷與深度擋下的命中不扣層', () => {
  const battle = battleSample();
  const engine = new ExpeditionEvents(battle, { 'wizard.shadow': 5 });
  const event: ExpeditionEvent = {
    skill: 'meteor_storm', atMs: 10, source: 'copy', depth: 0, kind: 'hit', targetId: 1, sequence: 0,
  };
  expect(engine.tags(event.skill)).not.toEqual(new ExpeditionEvents(battleSample()).tags(event.skill));
  expect(engine.shadowHit(event, 9)).toBe(9);
  expect(engine.shadowHit(event, 12)).toBe(2);
  expect(engine.shadowHit({ ...event, atMs: 209 }, 10)).toBe(10);
  expect(engine.shadowHit({ ...event, atMs: 210, depth: 1, source: 'talent' }, 10)).toBe(10);
  expect(battle.events).toMatchObject([{ source: 'talent', depth: 1, skill: 'meteor_storm' }]);
});

it('連續 15 分鐘以 60 Hz 推進，140 ms 普攻與 60 ms 複製不累積誤差', () => {
  const battle = battleSample();
  battle.skills.length = 1;
  const slots = expeditionClocks(battle, { weapon: { agi: 0, baseAspd: 193 }, active: { dex: 100, int: 0 } }, 'new');
  const engine = new ExpeditionEvents(battle);
  const basic: number[] = [];
  const copies: number[] = [];
  const originals: number[] = [];
  const actions = {
    chance: () => 1,
    release: (event: ExpeditionEvent) => {
      if (event.skill === battle.basic.id) basic.push(event.atMs);
      else if (event.source === 'copy') copies.push(event.atMs);
      else originals.push(event.atMs);
      return true;
    },
  };
  for (let i = 0; i < 54000; i++) engine.step(slots, 1000 / 60, actions);
  expect(basic).toHaveLength(Math.floor(900000 / 140));
  expect(originals).toHaveLength(900);
  expect(copies).toHaveLength(899);
  expect(Math.max(...basic.map((at, i) => Math.abs(at - 140 * (i + 1))))).toBeLessThan(0.001);
  expect(Math.max(...copies.map((at, i) => Math.abs(at - originals[i]! - 60)))).toBeLessThan(0.001);
});

it('讀檔重新編譯暗影天啟，拔除符文恢復火屬性，同時到期按序號執行', () => {
  const battle = battleSample();
  const events = new ExpeditionEvents(battle, { 'wizard.shadow': 5 });
  const dark = events.tags('meteor_storm');
  const original = { kind: 'cast', skill: 'firebolt', source: 'original', sequence: 0, depth: 0, atMs: 0 } as const;
  events.delayHit(original, 2, 60);
  events.delayHit(original, 1, 60);
  battle.events.reverse();
  const restored = new ExpeditionEvents(battle);
  expect(restored.tags('meteor_storm')).not.toEqual(dark);
  const ids: number[] = [];
  restored.step([], 60, { chance: () => 0, release: event => { ids.push(event.targetId!); return true; } });
  expect(ids).toEqual([2, 1]);
});

it.each([0, 45])('正式遠征固定 ASPD 加值 %i 時，零冷卻火箭術仍每秒一發，複製間隔 60 ms', flatAspd => {
  const sim = new DefaultBattleSimulator();
  sim.init({ ...legacyExpedition().setup, stageId: 'prontera', phasedSkills: true, rng: () => 0.1 });
  sim.spawnTestMonster({ defId: 'poring', x: sim.playerX + 30, y: sim.playerY, hp: 1000000 });
  sim.stats = { ...sim.stats, agi: 0, flatAspd, dex: 100, int: 0, doubleChance: 1.35 };
  const slot = createRuntimeSkillSlot('firebolt', false);
  sim.skills.push(slot);
  const host = sim.buildSkillHost(sim.getBuffSnapshot());
  const attack = sim.getSkillTooltipStats(sim.skills[0].id);
  expect(attack?.cooldownMs).toBe(flatAspd ? 140 : 1000);
  expect(attack?.overflow?.attack?.damageMultiplier).toBeCloseTo(flatAspd ? 1.24 : 1);
  const releases: number[] = [];
  for (let time = 20; time <= 3120; time += 20) {
    tickSkillSlot(slot, 20, host);
    for (const event of sim.drainEvents()) if (event.type === 'skill_cast') releases.push(time);
  }
  expect(releases).toEqual([1000, 1060, 1120, 2000, 2060, 2120, 3000, 3060, 3120]);
  expect(slot.casts).toBe(3);
});

it('暴擊率 100% 時，普通中毒和流血仍各自跳一次非暴擊傷害', () => {
  const sim = new DefaultBattleSimulator();
  sim.init(legacyExpedition().setup);
  const statuses = createEmptyMonsterStatuses();
  Object.assign(statuses, { poisonMs: 1000, poisonDps: 20, bleedMs: 1000, bleedDps: 40 });
  const hits = tickMonsterStatuses({ statuses, stats: { ...sim.stats, critChance: 1 }, derived: sim.derived,
    buffs: sim.getBuffSnapshot(), dtMs: 500, monsterIsBoss: false, easyMode: false, rng: () => 0 });
  expect(hits).toMatchObject([{ status: 'poison', crit: false, amount: 10 }, { status: 'bleed', crit: false, amount: 20 }]);
});
