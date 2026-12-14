import { expect, it } from 'vitest';
import { normalizeAccountStash } from '../../inventory/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../../characters/character.rules';
import { initialStats } from '../../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../../difficulty/difficulty.catalog';
import { ForgeQuality } from '../../equipment/forge.constants';
import { getCardSlotCount } from '../../equipment/equipment.rules';
import { rollSlotDropAffixes, rollTieredSlotAffixes } from '../../equipment/affix-slots.rules';
import { decodeRunSnapshot, encodeRunSnapshot } from '../../saves/run-session/snapshot-codec';
import { parseCheatCommand } from './cheat-commands';
import { createBattleSimulator } from '../../runtime/battle-simulator';

/** 建立無永久儲存相依的單機測試局。 */
function testRun(stageId = 'prontera', rng = () => 0.8) {
  const sim = createBattleSimulator();
  const config = {
    stageId, difficulty: DEFAULT_DIFFICULTY, stash: normalizeAccountStash({}), rng,
    character: createCharacter({ name: 'CheatTester', job: 'swordsman', slot: 0,
      look: DEFAULT_CHARACTER_LOOK, stats: initialStats() }, { id: 'cheat-test', createdAt: 1, characters: [] }),
  };
  sim.init(config);
  return { sim, config };
}

it.each<[string, Record<string, unknown>]>([
  ['/lv 15', { player: { level: 15 } }], ['/zeny 123', { loot: { zeny: 123 } }],
  ['/exp 500', { player: { pendingLevelUps: expect.any(Number) } }],
  ['/hp', { player: { hp: expect.any(Number) } }], ['/god', { cheat: { god: true } }],
  ['/kill', { monsters: [] }], ['/spawn poring 2 elite', { monsters: expect.arrayContaining([expect.objectContaining({ defId: 'poring', elite: true })]) }],
  ['/boss', { monsters: expect.arrayContaining([expect.objectContaining({ tier: 'mvp' })]) }],
  ['/skill firebolt 4', { player: { skills: expect.arrayContaining([expect.objectContaining({ id: 'firebolt', level: 4 })]) } }],
  ['/item 1104 2', { loot: { gear: expect.arrayContaining([expect.objectContaining({ itemId: 1104 })]) } }],
  ['/card 4001', { loot: { cards: [4001] } }], ['/stat dex 99', { cheat: { attributes: { dex: 99 } } }],
  ['/time 2:03', { wave: { elapsedMs: 123000 } }], ['/speed 1.5', { cheat: { speed: 1.5 } }],
  ['/levelup', { pendingPicker: { source: 'level' } }], ['/chest', { pendingPicker: { source: 'chest' } }],
  ['/crit 250', { player: { stats: { critChance: 2.5 } } }], ['/double 350', { player: { stats: { doubleChance: 3.5 } } }],
])('%s 只改資料並標記本局', (input, expected) => {
  const { sim } = testRun();
  const parsed = parseCheatCommand(input, true);
  if (parsed.kind !== 'command') throw new Error(input);
  expect(sim.applyCheat(parsed.command)).toBeNull();
  expect(sim.getState()).toMatchObject(expected);
  expect(sim.getState().cheat?.commands).toEqual([parsed.command.kind]);
});

it.each([
  ['/item 1101 2 legendary', 1101, ForgeQuality.Legendary, 2],
  ['/item 2630 1 artifact', 2630, ForgeQuality.Artifact, 1],
] as const)('%s 按本局部位詞綴池與卡槽建立裝備', (input, itemId, quality, count) => {
  const { sim, config } = testRun();
  const parsed = parseCheatCommand(input, true);
  if (parsed.kind !== 'command') throw new Error(input);
  expect(sim.applyCheat(parsed.command)).toBeNull();
  const { gear } = sim.getState().loot;
  expect(gear).toHaveLength(count);
  expect(new Set(gear.map(({ uid }) => uid)).size).toBe(count);
  for (const item of gear) {
    expect(item).toMatchObject({
      itemId, quality, tier: 1, ilvl: 1, refine: 0, affixPoolRules: 2,
      // 新局帶 affixTierRules，/item 走 T1～T7 詞綴階級。
      affixes: rollTieredSlotAffixes(itemId, quality, 1, config.rng, 1, 2),
      cards: Array.from({ length: getCardSlotCount(itemId, quality) }, () => null),
    });
    expect(item.affixes?.length).toBeGreaterThan(0);
  }
  const snapshot = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot()))!;
  expect(sim.fromSnapshot(snapshot, config).loot.gear).toMatchObject(gear);
});

it('/item 保留粗糙與指定普通，底材上限保護直接送入的品質值', () => {
  const { sim } = testRun('prontera', () => 0);
  expect(sim.applyCheat({ kind: 'item', id: 1101, count: 1, quality: ForgeQuality.Poor })).toBeNull();
  expect(sim.applyCheat({ kind: 'item', id: 2104, count: 1, quality: ForgeQuality.Common })).toBeNull();
  expect(sim.applyCheat({ kind: 'item', id: 1101, count: 1, quality: ForgeQuality.Artifact })).toBeNull();
  expect(sim.getState().loot.gear).toMatchObject([
    { itemId: 1101, quality: ForgeQuality.Poor, affixes: [] },
    { itemId: 2104, quality: ForgeQuality.Common, forge: { startQuality: ForgeQuality.Common } },
    { itemId: 1101, quality: ForgeQuality.Legendary },
  ]);
});

it('無效目標不標記。續玩還原作弊種類、倍率和獨立的結算標記', () => {
  const { sim, config } = testRun();
  expect(sim.applyCheat({ kind: 'spawn', id: 'invalid_monster', count: 2 })).toBe('chat.command.unknownTarget');
  expect(sim.getState().cheat).toBeUndefined();
  sim.applyCheat({ kind: 'god' });
  sim.applyCheat({ kind: 'crit', amount: 250 });
  sim.applyCheat({ kind: 'zeny', amount: 654321 });
  const snapshot = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot()))!;
  expect(sim.fromSnapshot(snapshot, config)).toMatchObject({ cheat: { commands: ['god', 'crit', 'zeny'], god: true },
    player: { stats: { critChance: 2.5 } }, loot: { zeny: 654321 } });
  expect(sim.abort().cheat?.commands).toEqual(['god', 'crit', 'zeny']);
});

it('無敵也阻止已經施加的擴充異常狀態扣血', () => {
  const { sim, config } = testRun();
  sim.init({ ...config, expandedContent: true });
  Object.assign(sim, { playerStatuses: [{ id: 'poison', remainingSec: 5, durationSec: 5, tickAccSec: 0.98, stacks: 1 }] });
  const hp = sim.getState().player.hp;
  sim.applyCheat({ kind: 'god' });
  expect(sim.step(100, { moveX: 0, moveY: 0 }).player.hp).toBe(hp);
});

it.each([
  ['prontera', 900, 'mastering', 120],
  ['byalan', 900, 'kraken', 120],
  ['pyramid', 720, 'osiris', 180],
] as const)('/time 跳到 %s 關卡上限時，先排程 MVP 並保留完整限時', (stageId, seconds, boss, limit) => {
  const { sim } = testRun(stageId);
  const idle = { moveX: 0, moveY: 0 };
  sim.applyCheat({ kind: 'time', amount: seconds });
  for (let i = 0; i < 8; i++) sim.step(50, idle);

  const before = sim.getState();
  expect(before.wave.elapsedMs).toBe(seconds * 1000 + 400);
  expect(before.wave.mvpEnrageAtMs).toBeGreaterThanOrEqual((seconds + limit) * 1000);
  expect(before.wave.mvpEnrageAtMs).toBeLessThanOrEqual((seconds + limit) * 1000 + 400);
  expect(before.wave.mvpEnraged).toBe(false);
  expect(before.summary).toBeNull();
  expect(sim.drainEvents()).toContainEqual(expect.objectContaining({ type: 'boss_announce', defId: boss, tier: 'mvp' }));

  sim.applyCheat({ kind: 'time', amount: seconds + limit + 1 });
  const overtime = sim.step(50, idle);
  const events = sim.drainEvents();
  expect(overtime.wave.mvpEnraged).toBe(true);
  expect(overtime.monsters.find((m) => m.defId === boss)?.enraged).toBe(false);
  expect(overtime.summary).toBeNull();
  expect(events.filter((event) => event.type === 'announce')).toEqual([
    { type: 'announce', key: '¡Se acabó el tiempo! Lluvia de meteoritos' },
  ]);
});

it('/time 後擊敗正常排程的首領，等待拾取倒數並產生作弊局勝利結算', () => {
  const { sim } = testRun();
  const idle = { moveX: 0, moveY: 0 };
  sim.applyCheat({ kind: 'time', amount: 720 });
  for (let i = 0; i < 8; i++) sim.step(50, idle);
  expect(sim.getState().monsters.some((m) => m.defId === 'mastering')).toBe(true);
  expect(sim.getState().summary).toBeNull();

  sim.applyCheat({ kind: 'kill' });
  for (let i = 0; i < 500 && !sim.getState().summary; i++) {
    const state = sim.step(50, idle);
    if (state.pendingPicker) sim.choosePickerOption(0);
  }
  expect(sim.getState().summary).toMatchObject({
    victory: true, mvpsDefeated: ['mastering'], cheat: { commands: ['time', 'kill'] },
  });
});
