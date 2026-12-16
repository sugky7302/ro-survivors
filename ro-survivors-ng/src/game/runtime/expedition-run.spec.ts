import { expect, it } from 'vitest';
import { normalizeAccountStash } from '../inventory/account-stash';
import { decodeRunSnapshot, encodeRunSnapshot } from '../saves/run-session/snapshot-codec';
import { legacyExpedition } from '../testing/legacy-expedition';
import { DefaultBattleSimulator } from './battle-simulator';

const idle = { moveX: 0, moveY: 0 };

/** 固定種子、訓練長劍與放大素質，只驗證流程，不推估正式平衡。 */
function fixture() {
  const { first, setup } = legacyExpedition();
  const config = {
    ...setup, stageId: 'prontera', firstExpedition: true, phasedSkills: true, seed: 42,
    character: { ...first, equipped: { weapon: 'training' }, level: 5000,
      expedition: { core: 'bash', banished: [] },
      stats: { ...first.stats, str: 2500, vit: 500, agi: 190 } },
    stash: normalizeAccountStash({ inventory: [{ itemId: 1104, uid: 'training', tier: 1, quality: 2,
      refine: 4, ilvl: 15, cards: [null], affixes: [] }] }),
  };
  const sim = new DefaultBattleSimulator();
  sim.init(config);
  return { sim, config };
}

it.each([true, false])('同一步撿寶箱和升級都保留，寶箱先處理 %s', chestFirst => {
  const { sim, config } = fixture();
  sim.zeny = 500;
  sim.exp = sim.expNext - 1;
  for (const kind of chestFirst ? ['chest', 'gem'] as const : ['gem', 'chest'] as const) {
    sim.pickups.push({ id: sim.nextEntityId++, kind, x: sim.playerX, y: sim.playerY - 20, value: 1,
      dead: false, magnetizing: false, vacuum: false });
  }
  const sources = [];
  for (let i = 0; i < 3; i++) {
    sim.step(50, idle);
    if (!sim.pendingPicker) break;
    const hand = sim.pendingPicker;
    sources.push(hand.source);
    const snapshot = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(0)))!;
    sim.fromSnapshot(snapshot, config);
    expect(sim.pendingPicker?.choices).toEqual(hand.choices);
    sim.choosePickerOption(0);
  }
  expect(sources).toEqual(chestFirst ? ['chest', 'level'] : ['level', 'chest']);
  expect(sim.chestsOpened).toBe(1);
  expect(sim.runItemSlots.size).toBe(1);
  expect(sim.skillSlots).toHaveLength(1);
  sim.init({ ...config, character: { ...config.character, expedition: { core: null, banished: [] } } });
  expect(sim.skills.map(s => s.level)).toEqual([1]);
  expect(sim.runItemSlots.size).toBe(0);
});

it('死亡結算不發勝利或首領獎勵', () => {
  const { sim } = fixture();
  sim.hurtPlayer(sim.hp * 10, undefined, true, 'poring');
  for (let i = 0; i < 40; i++) sim.step(50, idle);
  expect(sim.summary).toMatchObject({ victory: false, aborted: false, mvpsDefeated: [] });
});

/** 以固定步進驗證最終 MVP 的時間、傷害、卡片與結算可重現。 */
function runField(resume: boolean) {
  const { sim, config } = fixture();
  let threshold = 0;
  let boss = 0;
  const choices: string[] = [];
  for (let i = 0; i < 19000 && !sim.summary; i++) {
    sim.step(50, idle);
    sim.drainEvents();
    if (resume && sim.elapsedMs === 810050) {
      const snapshot = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(0)))!;
      sim.fromSnapshot(snapshot, config);
    }
    while (sim.pendingPicker) {
      const cards = sim.pendingPicker.choices;
      const pick = Math.max(0, cards.findIndex(c => c.targetId === 'bash'));
      choices.push(cards[pick].id);
      sim.choosePickerOption(pick);
    }
    if (!threshold && sim.skills.some(s => !s.isBasic && s.level >= 5)) threshold = sim.elapsedMs;
    if (!boss && sim.mvpsDefeated.length) boss = sim.elapsedMs;
  }
  const damage = sim.buildDamageLogSnapshot().map(s => [s.skillId, s.totalDamage]);
  return { threshold, boss, damage, choices, items: [...sim.runItemSlots.values()], summary: sim.summary };
}

it('固定裝備完整跑到首領結算，續玩保留選卡歷史與獎勵', { timeout: 60000 }, () => {
  const original = runField(false);
  const resumed = runField(true);
  expect(original.summary?.victory).toBe(true);
  // 快照把經驗四捨五入成整數，續玩後的小數尾差最多差 1，其餘必須完全一致。
  expect(Math.abs(resumed.summary!.baseExpGained - original.summary!.baseExpGained)).toBeLessThanOrEqual(1);
  expect({ ...resumed, summary: { ...resumed.summary, baseExpGained: 0 } })
    .toEqual({ ...original, summary: { ...original.summary, baseExpGained: 0 } });
  expect(original.summary?.lootGear.every(item => item.baseProgress?.tier === 1)).toBe(true);
  expect({ threshold: original.threshold, boss: original.boss, damage: original.damage, cards: original.choices.length }).toEqual({
    threshold: 132100, boss: 812300, cards: 34,
    damage: [['atk_sword', 16277], ['sword_dance', 16275], ['bash', 5991], ['demoralizing_shout', 2667]],
  });
});

it('同一個存檔保留多層狀態與尚未觸發的排程，各事件只執行一次', () => {
  const { sim, config } = fixture();
  const id = sim.spawnTestMonster({ defId: 'poring', x: sim.playerX + 320, y: sim.playerY, hp: 100000 })!;
  const statuses = sim.monstersById.get(id)!.statuses;
  statuses.poisonLayers = [
    { source: 'poison', dps: 10, remainingMs: 2000, tickMs: 200 },
    { source: 'venom', dps: 15, remainingMs: 1000, tickMs: 400 },
  ];
  sim.atomHost.schedule(40, { kind: 'showFx', x: 123, y: 456, radius: 80, fx: 'fx_smoke', durationMs: 120 });
  const snapshot = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(10)))!;
  const restored = new DefaultBattleSimulator();
  restored.fromSnapshot(snapshot, config);
  expect(restored.monstersById.get(id)?.statuses.poisonLayers).toEqual(statuses.poisonLayers);
  for (const run of [sim, restored]) {
    run.drainEvents();
    for (let i = 0; i < 3; i++) run.step(20, idle);
    expect(run.drainEvents().filter(event => event.type === 'fx' && event.x === 123)).toHaveLength(1);
  }
  expect(restored.monstersById.get(id)?.statuses.poisonLayers).toEqual(statuses.poisonLayers);
});
