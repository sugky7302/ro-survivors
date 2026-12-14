import { expect, it } from 'vitest';
import { createEmptyMonsterStatuses, needsStatusTick, tickMonsterStatuses } from '../combat/damage-pipeline';
import { legacyExpedition } from '../testing/legacy-expedition';
import { getBuffSnapshot } from './battle-buffs';
import { DefaultBattleSimulator } from './battle-simulator';
import { skillProjection } from './battle-skill-host';

it('增益刷新、消耗、門檻變化、到期及讀檔時的快取與重算一致', () => {
  const { setup } = legacyExpedition();
  const sim = new DefaultBattleSimulator();
  sim.init(setup);
  /** 跨越變更邊界後與直接重算的技能資料比對。 */
  function compare() {
    expect(sim.getBuffSnapshot()).toEqual(getBuffSnapshot.call(sim, 'direct'));
    expect(skillProjection(sim)).toEqual(skillProjection(sim, 'direct'));
    expect(skillProjection(sim)).toBe(skillProjection(sim));
  }
  compare();
  const old = skillProjection(sim);
  sim.addOrRefreshBuff('agiDex', 100, 100);
  sim.addOrRefreshBuff('kaupe', 1, 200, 2);
  expect(skillProjection(sim)).not.toBe(old);
  expect(skillProjection(sim).stats.dex).toBeGreaterThan(old.stats.dex);
  expect(sim.getBuffSnapshot()).toBe(sim.getBuffSnapshot());
  compare();
  sim.spendBuff('kaupe');
  compare();
  sim.addOrRefreshBuff('damage', 0.2, 100);
  compare();
  sim.addOrRefreshBuff('damage', 0.5, 100);
  compare();
  for (let i = 0; i < 5; i++) sim.step(50, { moveX: 0, moveY: 0 });
  compare();
  expect(skillProjection(sim).stats.dex).toBe(old.stats.dex);
  const previous = skillProjection(sim);
  sim.fromSnapshot(sim.toSnapshot(0), setup);
  compare();
  expect(skillProjection(sim)).not.toBe(previous);
});

it('狀態略過與逐步重算保留多層毒傷、到期時間與來源', () => {
  const sim = new DefaultBattleSimulator();
  sim.init(legacyExpedition().setup);
  const states = [createEmptyMonsterStatuses(), createEmptyMonsterStatuses()];
  for (let i = 0; i < 100; i++) {
    const ticks = states.map((statuses, index) => {
      if (i === 5) {
        statuses.poisonMs = 1350;
        statuses.poisonLayers = [
          { source: 'a', dps: 10, remainingMs: 1350, tickMs: 0 },
          { source: 'b', dps: 20, remainingMs: 850, tickMs: 50 },
        ];
      }
      if (i === 50) statuses.vulnMs = 150;
      if (index && !needsStatusTick(statuses)) return [];
      return tickMonsterStatuses({ statuses, dtMs: 50, stats: sim.stats, derived: sim.derived,
        buffs: sim.getBuffSnapshot(), monsterIsBoss: false, easyMode: false, rng: () => 0 });
    });
    expect(ticks[0]).toEqual(ticks[1]);
    expect(states[0]).toEqual(states[1]);
  }
  expect(needsStatusTick(states[0]!)).toBe(false);
});

it('同種子每步重算與快取的選卡、事件及快照一致', () => {
  const results = [true, false].map(direct => {
    const sim = new DefaultBattleSimulator();
    sim.init({ ...legacyExpedition().setup, seed: 27 });
    sim.addOrRefreshBuff('damage', 0.2, 300);
    if (direct) sim.getBuffSnapshot = () => getBuffSnapshot.call(sim, 'direct');
    const choices = [];
    for (let i = 0; i < 60; i++) {
      if (direct) sim.recomputeStats(false);
      sim.step(50, { moveX: 0, moveY: 0 });
      if (i % 10 === 0) choices.push(sim.rollCurrentLevelChoices(), sim.rollCurrentChestChoices());
    }
    return { choices, events: sim.drainEvents(), save: sim.toSnapshot(0) };
  });
  expect(results[1]).toEqual(results[0]);
});

it('中間步開啟選卡時可立即保存，舊快照可重建傷害明細', () => {
  const sim = new DefaultBattleSimulator();
  const { setup } = legacyExpedition();
  sim.init(setup);
  sim.recordSkillDamage('bash', 'main', 7, 7, false);
  const first = sim.buildDamageLogSnapshot()[0]!;
  expect(sim.buildDamageLogSnapshot()[0]).toBe(first);
  sim.recordSkillDamage('bash', 'main', 3, 3, false);
  expect(first.totalDamage).toBe(7);
  expect(sim.buildDamageLogSnapshot()[0]?.totalDamage).toBe(10);
  sim.exp = sim.expNext - 1;
  sim.pickups.push({ id: sim.nextEntityId++, kind: 'gem', x: sim.playerX, y: sim.playerY - 20,
    value: 1, dead: false, magnetizing: false, vacuum: false });
  const phase = sim.stepIntermediate(50, { moveX: 0, moveY: 0 });
  expect(phase.phase).toBe('picker');
  const saved = sim.toSnapshot(5);
  const restored = new DefaultBattleSimulator();
  restored.fromSnapshot(saved, setup);
  expect(restored.getState().pendingPicker).toEqual(sim.getState().pendingPicker);
  expect(restored.buildDamageLogSnapshot()).toEqual(sim.buildDamageLogSnapshot());
  restored.fromSnapshot({ ...saved, skillCounts: undefined }, setup);
  expect(restored.buildDamageLogSnapshot()[0]).toMatchObject({ totalDamage: 10, hits: 1 });
});
