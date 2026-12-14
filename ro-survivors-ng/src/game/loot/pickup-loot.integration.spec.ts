import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '../inventory/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';

import { createBattleSimulator } from '../runtime/battle-simulator';
import type { BattleInitConfig } from '../runtime/battle-init';
import { EXPEDITION_ITEMS } from '../run-items/expedition-items';

const CENTER = 4096;
const IDLE = { moveX: 0, moveY: 0 };

/** 以固定地圖與亂數建立拾取測試。 */
function start(rng = () => 0.99) {
  const config: BattleInitConfig = {
    character: createCharacter(
      { name: 'Loot', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
      { id: 'pickup-loot-test', createdAt: 1, characters: [] },
    ),
    stash: normalizeAccountStash({}), stageId: 'prontera', difficulty: DEFAULT_DIFFICULTY,
    mapBounds: { width: 8192, height: 8192, spawnX: CENTER, spawnY: CENTER },
    seed: 1, rng,
  };
  const sim = createBattleSimulator();
  sim.init(config);
  return { sim, config, snapshot: sim.toSnapshot(0) };
}

/** 以正常普攻擊殺精英，保留死亡當步的地面掉落供整合測試。 */
function defeatElite(sim: ReturnType<typeof createBattleSimulator>) {
  const id = sim.spawnTestMonster({
    defId: 'poring', elite: true, x: CENTER + 55, y: CENTER - 26, hp: 1, bornAtSec: -1,
    statuses: { stunMs: 10000 },
  });
  expect(id).not.toBeNull();
  for (let tick = 0; tick < 40; tick++) {
    const state = sim.step(16, IDLE);
    if (sim.drainEvents().some((event) => event.type === 'monster_die' && event.monsterId === id)) {
      return state;
    }
  }
  throw new Error('普攻沒有擊殺精英波利');
}

describe('經驗結晶與寶箱的戰鬥流程', () => {
  it('近身擊殺後先掉落結晶，吸附到玩家後才依原作公式增加戰鬥 EXP', () => {
    const { sim, config, snapshot } = start();
    const initial = sim.fromSnapshot({
      ...snapshot, expNext: 1000, combo: { count: 19, tier: 0, timerMs: 3000, best: 19 },
      bosses: [{ id: 'poring', x: CENTER, y: CENTER + 7, hp: 1, maxHp: 1 }],
    }, config);

    for (const dt of [50, 50, 49]) sim.step(dt, IDLE);
    const afterKill = sim.step(1, IDLE);
    expect(sim.drainEvents()).toContainEqual(expect.objectContaining({ type: 'monster_die', defId: 'poring' }));
    expect(afterKill.combo.count).toBe(20);
    expect(afterKill.player.exp).toBe(initial.player.exp);
    const gem = afterKill.pickups.find(({ kind }) => kind === 'gem');
    expect(gem).toMatchObject({ x: CENTER, value: Math.max(1, Math.round(1 * 1)), magnetizing: true });

    const flying = sim.step(8, IDLE);
    expect(flying.player.exp).toBe(initial.player.exp);
    expect(flying.pickups.find(({ id }) => id === gem?.id)?.y).toBeLessThan(gem!.y);

    const collected = sim.step(30, IDLE);
    expect(collected.pickups.some(({ id }) => id === gem?.id)).toBe(false);
    expect(collected.player.exp - initial.player.exp).toBe(gem!.value * initial.player.stats.expMult);
    expect(sim.step(30, IDLE).player.exp).toBe(collected.player.exp);
  });

  it('同批吸附三種經驗結晶時，每顆只在入袋時送出低音量音效', () => {
    const { sim, config, snapshot } = start();
    sim.fromSnapshot({
      ...snapshot, expNext: 1000,
      pickups: ['gem_blue', 'gem_yellow', 'gem_red'].map((kind, index) => ({
        kind, x: CENTER, y: CENTER - 20, value: index + 1,
      })),
    }, config);
    const state = sim.step(25, IDLE);
    expect(state.pickups).toHaveLength(0);
    const events = sim.drainEvents();
    expect(events.filter((event) => event.type === 'pickup' && event.kind === 'gem')).toHaveLength(3);
    expect(events.filter((event) => event.type === 'sfx' && event.sound === 'ef_coin2')).toEqual(
      Array.from({ length: 3 }, () => ({ type: 'sfx', sound: 'ef_coin2', volume: 0.2, limit: 2, minIntervalMs: 40 })),
    );
    expect(state.player.exp).toBe(6 * state.player.stats.expMult);
  });

  it('金幣入袋才增加金額並送出獨立節流的 ef_coin 音效', () => {
    const { sim, config, snapshot } = start();
    const initial = sim.fromSnapshot({
      ...snapshot,
      pickups: [2, 5, 8].map((value) => ({ kind: 'zeny', x: CENTER, y: CENTER - 20, value })),
    }, config);
    expect(initial.pickups).toHaveLength(3);

    const collected = sim.step(25, IDLE);
    expect(collected.pickups).toHaveLength(0);
    expect(collected.loot.zeny - initial.loot.zeny).toBe(15);
    expect(sim.drainEvents().filter((event) => event.type === 'sfx')).toEqual(
      Array.from({ length: 3 }, () => ({ type: 'sfx', sound: 'ef_coin', volume: 0.25, limit: 2, minIntervalMs: 40 })),
    );
    expect(sim.step(25, IDLE).loot.zeny).toBe(collected.loot.zeny);
  });

  it('從原作快照還原三種經驗結晶與木寶箱，站在吸附範圍外時保留在地上', () => {
    const { sim, config, snapshot } = start();
    const kinds = ['gem_blue', 'gem_yellow', 'gem_red', 'chest'];
    sim.fromSnapshot({
      ...snapshot,
      pickups: kinds.map((kind, index) => ({ kind, x: CENTER + 170, y: CENTER + index * 12, value: index + 1 })),
    }, config);
    const state = sim.step(50, IDLE);
    expect(state.pickups.map(({ kind, x }) => ({ kind, x }))).toEqual([
      { kind: 'gem', x: CENTER + 170 }, { kind: 'gem', x: CENTER + 170 },
      { kind: 'gem', x: CENTER + 170 }, { kind: 'chest', x: CENTER + 170 },
    ]);
    expect(state.player.exp).toBe(0);
    expect(sim.toSnapshot(0).pickups.map(({ kind }) => kind)).toEqual(kinds);
  });

  it('玩家進入拾取範圍且 Zeny 足夠時，寶箱才飛向玩家並開啟', () => {
    const { sim, config, snapshot } = start();
    const pickups = [{ kind: 'chest', x: CENTER + 100, y: CENTER - 20, value: 0 }];
    sim.fromSnapshot({ ...snapshot, pickups }, config);
    expect(sim.step(50, IDLE).pickups[0]).toMatchObject({ x: CENTER + 100, magnetizing: false });
    const funded = sim.fromSnapshot({ ...snapshot, pickups, zeny: 500 }, config);
    const flying = sim.step(50, IDLE);
    expect(flying.pickups[0]).toMatchObject({ x: CENTER + 45, magnetizing: true });
    expect(flying.loot.zeny).toBe(funded.loot.zeny);
    sim.step(50, IDLE);
    const opened = sim.step(50, IDLE);
    expect(opened.pickups).toEqual([]);
    expect(opened.loot.chestsOpened).toBe(1);
    expect(opened.loot.zeny).toBeLessThan(funded.loot.zeny);
  });

  it('擊殺精英後，木寶箱飛向角色、扣一次 Zeny，並在選擇後發放內容', () => {
    const { sim, config, snapshot } = start(() => 0.73);
    sim.fromSnapshot({ ...snapshot, zeny: 55, expNext: 10000 }, config);
    const afterKill = defeatElite(sim);
    const chest = afterKill.pickups.find(({ kind }) => kind === 'chest');
    expect(chest).toMatchObject({ magnetizing: true });
    expect(afterKill.loot.chestsOpened).toBe(0);

    let opened = afterKill;
    for (let tick = 0; tick < 8 && opened.phase === 'running'; tick++) opened = sim.step(16, IDLE);
    expect(opened).toMatchObject({
      phase: 'picker', pendingPicker: { source: 'chest', chestCost: 30 },
      loot: { zeny: 25, chestsOpened: 1 },
    });
    expect(opened.pickups.some(({ id }) => id === chest?.id)).toBe(false);
    const rewardIndex = opened.pendingPicker!.choices.findIndex(({ kind }) => kind === 'run_item');
    expect(rewardIndex).toBeGreaterThanOrEqual(0);
    const choice = opened.pendingPicker!.choices[rewardIndex]!;
    const rewarded = sim.choosePickerOption(rewardIndex);
    expect(rewarded.loot.chestsOpened).toBe(1);
    expect(rewarded.player.runItems[choice.targetId]).toMatchObject({ stacks: 1, vals: [choice.amount] });
  });

  it('Zeny 不足時，走近精英寶箱會顯示原作金額，2.5 秒內限顯示一次', () => {
    const { sim, config, snapshot } = start(() => 0.73);
    sim.fromSnapshot({ ...snapshot, expNext: 10000 }, config);
    const afterKill = defeatElite(sim);
    const chest = afterKill.pickups.find(({ kind }) => kind === 'chest');
    expect(chest).toMatchObject({ x: CENTER + 55, magnetizing: false });
    expect(sim.step(16, IDLE).pickups).toContainEqual(expect.objectContaining({ id: chest!.id, x: chest!.x }));
    /** 只讀取玩家會看到的掉落提示。 */
    const messages = () => sim.drainEvents().filter((event) => event.type === 'chest_insufficient_zeny');
    expect(messages()).toEqual([]);
    for (let tick = 0; tick < 15; tick++) sim.step(16, { moveX: 1, moveY: 0 });
    expect(messages()).toEqual([
      { type: 'chest_insufficient_zeny', have: expect.any(Number), cost: 30 },
    ]);
    const close = sim.getState();
    expect(close).toMatchObject({ phase: 'running', loot: { chestsOpened: 0 } });
    expect(close.pickups).toContainEqual(expect.objectContaining({ id: chest!.id, x: chest!.x }));
    for (let tick = 0; tick < 46; tick++) sim.step(50, IDLE);
    expect(messages()).toEqual([]);
    for (let tick = 0; tick < 8; tick++) sim.step(50, IDLE);
    expect(messages()).toHaveLength(1);
  });

  it('累積模式先存入精英寶箱，續玩後從升級領取且不重複扣款', () => {
    const { sim, config, snapshot } = start(() => 0.73);
    sim.fromSnapshot({
      ...snapshot, zeny: 55, expNext: 10000, difficulty: { ...snapshot.difficulty, bank: 1 },
    }, config);
    defeatElite(sim);
    let banked = sim.getState();
    for (let tick = 0; tick < 8 && !banked.player.bankedChests; tick++) banked = sim.step(16, IDLE);
    expect(banked).toMatchObject({
      phase: 'running', pendingPicker: null,
      loot: { zeny: 25, chestsOpened: 1 }, player: { bankedChests: 1 },
    });
    const saved = sim.toSnapshot(0);
    expect(saved.banked).toEqual([30]);
    sim.fromSnapshot(saved, config);
    const opened = sim.step(16, { ...IDLE, openBank: true });
    expect(opened).toMatchObject({ phase: 'picker', pendingPicker: { source: 'chest', chestCost: 30 } });
    const hand = sim.toSnapshot(0);
    const resumed = sim.fromSnapshot(hand, config);
    expect(resumed.pendingPicker).toEqual(opened.pendingPicker);
    const reward = resumed.pendingPicker!.choices[0]!;
    const finished = sim.choosePickerOption(0);
    expect(finished).toMatchObject({ phase: 'running', loot: { zeny: 25, chestsOpened: 1 } });
    expect(finished.player.runItems[reward.targetId]?.stacks).toBe(1);
    expect(sim.toSnapshot(0).banked).toBeUndefined();
  });

  it('MVP 競技場的寶箱固定收 1 Zeny，不受此前開箱次數影響', () => {
    const { sim, config, snapshot } = start();
    sim.fromSnapshot({
      ...snapshot, stage: 'mvp_arena', chestsOpened: 3, zeny: 1,
      pickups: [{ kind: 'chest', x: CENTER, y: CENTER - 20, value: 0 }],
    }, { ...config, stageId: 'mvp_arena' });
    expect(sim.step(16, IDLE)).toMatchObject({
      phase: 'picker', pendingPicker: { source: 'chest', chestCost: 1 },
      loot: { zeny: 0, chestsOpened: 4 },
    });
  });

  it('一般模式的寶箱選項用盡時，只發放 30 點經驗且不加價', () => {
    const { sim, config, snapshot } = start();
    const startState = sim.fromSnapshot({
      ...snapshot, zeny: 30, expNext: 10000,
      pickups: [{ kind: 'chest', x: CENTER, y: CENTER - 20, value: 0 }],
      perks: { ...snapshot.perks, banished: EXPEDITION_ITEMS.map(item => item.id) },
    }, { ...config, expandedContent: false });
    const collected = sim.step(16, IDLE);
    expect(collected).toMatchObject({
      phase: 'running', pendingPicker: null, pickups: [], loot: { zeny: 30, chestsOpened: 0 },
    });
    expect(collected.player.exp).toBe(Math.floor(30 * startState.player.stats.expMult));
  });
});
