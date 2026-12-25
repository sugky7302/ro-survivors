import { createMulberry32 } from '@engine';
import { afterEach, expect, it, vi } from 'vitest';
import { computeDerivedCombatStats, equipGearItem } from '../equipment';
import { DEFAULT_DIFFICULTY, applyHuntLevel } from '../difficulty';
import { normalizeAccountStash } from '../inventory/account-stash';
import * as fieldRewards from '../loot/field-rewards';
import * as loot from '../loot/loot-system';
import type { LocalTowerReplay } from '../modes/endless-tower/tower.types';
import { prepareExpedition } from '../modes/expedition/entry';
import { prepareHunt } from '../modes/expedition/hunt';
import { startExpedition } from '../modes/expedition/start';
import { decodeRunSnapshot, encodeRunSnapshot, isRunSnapshotV1 } from '../saves/run-session';
import { getWorldEntryForStage } from '../stages/world-map.catalog';
import { legacyExpedition } from '../testing/legacy-expedition';
import { DefaultBattleSimulator } from './battle-simulator';
import type { BattleInitConfig } from './battle-init';

const options = { seed: 731, debugEvents: false, walkGrid: null, isWalkable: () => true };

afterEach(() => vi.restoreAllMocks());

/** 建立穿戴兩件探索者、兩件尋寶裝及一件可替換裝備的開局。 */
function discoveryLoadout() {
  const { first } = legacyExpedition();
  const character = { ...first, stats: { ...first.stats, luk: 80 }, level: 99,
    equipped: { head_top: 'head', garment: 'cape', acc1: 'ring', acc2: 'ring-2' } };
  const stash = normalizeAccountStash({ inventory: [
    { uid: 'head', itemId: 2207, cards: [], baseProgress: { tier: 2, fp: 6, branch: 'defense' } },
    { uid: 'cape', itemId: 2502, cards: [], baseProgress: { tier: 2, fp: 6, branch: 'defense' } },
    { uid: 'ring', itemId: 2614, cards: [], affixes: [{ stat: 'discovery', value: 0.12 }] },
    { uid: 'ring-2', itemId: 2614, cards: [], affixes: [{ stat: 'discovery', value: 0.12 }] },
    { uid: 'hat', itemId: 2214, cards: [], tier: 1 },
    { uid: 'plain', itemId: 2614, cards: [] },
  ] });
  return { character, stash };
}

/** 首圖經正式入場。吉芬樣本固定地獄 6 的真實狩獵設定。 */
function discoveryConfig(stageId: 'prontera' | 'geffen_dungeon'): BattleInitConfig {
  const loadout = discoveryLoadout();
  const entry = { ...loadout, stageId, difficulty: DEFAULT_DIFFICULTY, expandedContent: true, resuming: false, gearScore: 0 };
  if (stageId === 'prontera') return prepareExpedition(entry)!;
  const difficulty = applyHuntLevel(DEFAULT_DIFFICULTY, 'hell6');
  const hunt = prepareHunt(getWorldEntryForStage(stageId, true)!, difficulty)!;
  return { ...entry, hunt, difficulty, fieldDiscoveryRules: 1, standaloneBalanceRules: true };
}

/** 透過正式擊殺入口處理同一筆普通怪來源。 */
function defeatMob(sim: DefaultBattleSimulator, defId: string) {
  const id = sim.spawnTestMonster({ defId, x: sim.playerX + 50, y: sim.playerY, hp: 1, tier: 'normal' });
  sim.killMonster(sim.monsters.find(m => m.id === id)!);
}

it('原生基底套裝只計一次，換裝立即更新採計值，舊版固有效果可計入', () => {
  const { character, stash } = discoveryLoadout();
  const sim = new DefaultBattleSimulator();
  const config = { ...discoveryConfig('prontera'), character, stash };
  sim.init(config);
  expect(sim.stats.gearDiscovery).toBeCloseTo(0.24);
  expect(sim.stats.luckDiscoveryBonus).toBeCloseTo(0.21);
  expect(sim.stats.discovery).toBeCloseTo(0.29);
  expect(computeDerivedCombatStats(character, stash).discoveryPct).toBeCloseTo(41);
  const plain = equipGearItem(character, stash, 'plain', 'acc1').character;
  expect(computeDerivedCombatStats(plain, stash).discoveryPct).toBeCloseTo(33);
  const legacy = equipGearItem(plain, stash, 'hat', 'head_top').character;
  const legacyPreview = computeDerivedCombatStats(legacy, stash);
  expect(legacyPreview.discoveryPct).toBeCloseTo(31);
  const modern = { ...stash, inventory: stash.inventory.map(gear => gear.uid === 'hat'
    ? { ...gear, affixPoolRules: 2 as const } : gear) };
  expect(computeDerivedCombatStats(legacy, modern).discoveryPct).toBeCloseTo(28);
});

it.each(['prontera', 'geffen_dungeon'] as const)('%s 的擊殺品質與拾取詞綴共用上限，舊快照保留原規則', stage => {
  const config = discoveryConfig(stage);
  const drop = vi.spyOn(loot, 'rollMonsterDeathDrops');
  const picked = vi.spyOn(loot, 'rollDroppedGearInstance');
  const character = config.character;
  const original = new DefaultBattleSimulator();
  const started = startExpedition(config, options);
  original.init(started.base);
  const saved = decodeRunSnapshot(encodeRunSnapshot(original.toSnapshot(1)))!;
  expect(original.config.fieldDiscoveryRules).toBe(1);
  expect(saved.fieldDiscoveryRules).toBe(1);
  expect(isRunSnapshotV1({ ...saved, fieldDiscoveryRules: 2 })).toBe(false);
  expect(isRunSnapshotV1({ ...saved, stage: 'endless', hunt: undefined, fieldRoute: undefined })).toBe(false);

  const resumed = new DefaultBattleSimulator();
  resumed.fromSnapshot(saved, { ...started.base, character: { ...character, equipped: {} }, fieldDiscoveryRules: undefined });
  expect(resumed.toSnapshot(2).fieldDiscoveryRules).toBe(1);
  expect(resumed.stats.gearDiscovery).toBe(original.stats.gearDiscovery);

  const old = new DefaultBattleSimulator();
  old.fromSnapshot({ ...saved, fieldDiscoveryRules: undefined }, started.base);
  expect(old.toSnapshot(2).fieldDiscoveryRules).toBeUndefined();
  for (const [sim, effective] of [[original, 0.41], [resumed, 0.41], [old, 0.21]] as const) {
    defeatMob(sim, stage === 'prontera' ? 'poring' : 'geffen_whisper');
    expect(drop.mock.lastCall?.[0].discovery).toBeCloseTo(effective);
    sim.rollGear('verify-gear', 1104, 3);
    expect(picked.mock.lastCall?.[0].discovery).toBeCloseTo(effective);
    expect(picked.mock.lastCall?.[0].fieldBase).toBe(stage === 'prontera' ? 1 : 3);
  }
  expect(resumed.lootCards).toEqual(original.lootCards);
});

it.each([['luck', 0.1], ['greed', 0.1], ['exalted', 0.05], ['exploration', 0.05]] as const)(
  '%s 祕藥與選卡、寶箱、魔物卡片、結算材料及 MVP 獎都相容',
  (elixir, amount) => {
    const config = discoveryConfig('geffen_dungeon');
    const settle = vi.spyOn(fieldRewards, 'settleField');
    const drop = vi.spyOn(loot, 'rollMonsterDeathDrops');
    /** 固定同種祕藥和亂數，觀察裝備尋寶版本以外的獎勵。 */
    const run = (fieldDiscoveryRules?: 1) => {
      const sim = new DefaultBattleSimulator();
      // 此種子的 MVP 結算同時命中固定傳說和崇高。
      sim.init({ ...config, fieldDiscoveryRules, seed: 3116, testInitialSkills: ['bash'] });
      sim.runItemSlots.set('bag1', { item: 'elixir_' + elixir, vals: [amount], quality: 0 });
      sim.rng = createMulberry32(733);
      const cards = sim.rollCurrentLevelChoices(createMulberry32(700));
      const chests = sim.rollCurrentChestChoices();
      sim.pendingChestBoost = 1;
      const cursed = sim.rollCurrentChestChoices();
      const droppedCards = [];
      for (let i = 0; i < 40; i++) {
        defeatMob(sim, 'geffen_whisper');
        droppedCards.push(drop.mock.results.at(-1)!.value.pickups.filter((p: loot.RuntimePickup) => p.kind === 'card'));
      }
      // 強制命中魔物卡片，避免比對兩個都沒掉卡的樣本。
      sim.rng = () => 0;
      defeatMob(sim, 'geffen_whisper');
      const forcedCards = drop.mock.results.at(-1)!.value.pickups.filter((p: loot.RuntimePickup) => p.kind === 'card');
      expect(forcedCards).toContainEqual(expect.objectContaining({ itemId: 4102 }));
      const dropInput = drop.mock.lastCall![0];
      expect(dropInput.exploration).toBeCloseTo(elixir === 'exploration' ? amount : 0);
      expect(dropInput.zenyMult).toBeCloseTo(1.24 + (elixir === 'greed' ? amount : 0));
      sim.kills = 2400;
      sim.mvpsDefeated.push('doppelganger');
      sim.finishBattle(true, false);
      const settleInput = settle.mock.lastCall![0];
      expect(settleInput.materials).toBeCloseTo(0.21 + (elixir === 'greed' ? amount : 0));
      expect(settleInput.exalted).toBeCloseTo(elixir === 'exalted' ? amount : 0);
      const mvpGear = sim.summary!.lootGear;
      expect(mvpGear.map(gear => gear.mvpOrigin)).toEqual(['fixed', 'exalted']);
      return { cards, chests, cursed, droppedCards, forcedCards, materials: sim.summary?.fieldRewards, mvpGear };
    };
    expect(run(1)).toEqual(run());
  },
);

it('無盡塔的新局與舊重播不採計遠征裝備尋寶，也不保存遠征旗標', () => {
  const config = { ...discoveryConfig('prontera'), stageId: 'endless', hunt: undefined, firstExpedition: undefined,
    towerStartFloor: 1, towerMaxFloor: 1, towerFloorsMode: true };
  const replay: LocalTowerReplay = {
    id: 'old-tower', characterId: config.character.id, characterName: config.character.name,
    job: config.character.job, startedAt: 0, startFloor: 1, maxFloor: 1, floorReached: 1,
    score: 0, seed: options.seed, totalTicks: 0, runs: [], picks: [],
    build: { level: config.character.level, jobLevel: config.character.jobLevel, stats: config.character.stats,
      talents: {}, skills: [], towerUps: {}, equippedItemIds: [] },
  };
  for (const recording of [undefined, replay]) {
    const compare = (fieldDiscoveryRules?: 1) => {
      const run = startExpedition({ ...config, fieldDiscoveryRules }, { ...options, replay: recording });
      run.simulator.step(34, { moveX: 0, moveY: 0 });
      const snapshot = run.simulator.toSnapshot(10);
      expect(snapshot.fieldDiscoveryRules).toBeUndefined();
      return snapshot;
    };
    expect(compare(1)).toEqual(compare());
  }
});
