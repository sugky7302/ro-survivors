import { expect, it } from 'vitest';
import { normalizeAccountStash } from '@entities/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@entities/character';
import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import { decodeRunSnapshot, encodeRunSnapshot } from '@entities/run-session';
import { parseCheatCommand } from '@features/cheat-commands';
import { createBattleSimulator } from './battle-simulator';

/** 建立無永久儲存相依的單機測試局。 */
function testRun() {
  const sim = createBattleSimulator();
  const config = {
    stageId: 'prontera', difficulty: DEFAULT_DIFFICULTY, stash: normalizeAccountStash({}), rng: () => 0.8,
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
