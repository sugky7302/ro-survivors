import { expect, it } from 'vitest';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '../../characters';
import { parseCosmeticCollection } from '../../cosmetics';
import { DEFAULT_DIFFICULTY } from '../../difficulty';
import { normalizeAccountStash } from '../../inventory/account-stash';
import { prepareExpedition } from '../../modes/expedition/entry';
import { startExpedition } from '../../modes/expedition/start';
import { DefaultBattleSimulator } from '../../runtime/battle-simulator';
import { parsePetCollection } from '../../pets';
import { planRunSettlement } from '../../progression/run-settlement';
import { skippedStoryRewards } from '../../progression/run-rewards';
import { canCaptureRun, decodeRunSnapshot, encodeRunSnapshot, isRunSnapshotV1 } from '../../saves/run-session';
import { RunMode } from '../../saves/run-session/checkpoint';
import { GlastRescueController } from './story-controller';

const hero = createCharacter({
  name: 'Hero', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
}, { id: 'hero', createdAt: 1, characters: [] });
const character = { ...hero, jobLevel: 50, mvpsDefeated: ['baphomet'] };
const config = { character, stash: normalizeAccountStash(), stageId: 'glast_rescue', difficulty: DEFAULT_DIFFICULTY,
  expandedContent: false, resuming: false, gearScore: 1 };
const options = { seed: 734, debugEvents: true, walkGrid: null, isWalkable: () => true };
const map = { width: 150, height: 150, start: [150, 240] as const };

it('停用擴充仍接受本人既有巴風特紀錄。狩獵及救援資格互不替代', () => {
  const hunt = { ...config, stageId: 'glast_heim', character: { ...hero, level: 99 } };
  expect(prepareExpedition({ ...hunt, character: { ...hero, level: 51 } })).toBeNull();
  expect(prepareExpedition({ ...hunt, gearScore: 0 })?.hunt?.selection.entryId).toBe('hunt_glast_heim');
  expect(prepareExpedition({ ...config, useIncense: true })).toMatchObject({ isStory: true, useIncense: false });
  for (const resuming of [true, false]) {
    expect(prepareExpedition({ ...config, resuming, character: { ...character, jobLevel: 49 } })).toBeNull();
    expect(prepareExpedition({ ...config, resuming, gearScore: 999, character: { ...hero, jobLevel: 50 } })).toBeNull();
  }
});

it('囚車開門後才開始倒數。護送與決鬥均可續玩，玩家先到不能過關', () => {
  const init = prepareExpedition(config)!;
  const story = new GlastRescueController(map, options.isWalkable);
  const { simulator } = startExpedition(init, { ...options, story });
  const wagon = story.frame.wagon!;
  story.advance();
  story.tick(wagon, 0, 16);
  story.tick(wagon, 0, 250);
  expect(story.frame.wagon?.open).toBe(0.5);
  expect(story.rescueRoute).toEqual({ phase: 'freeing', progressMs: 250 });
  story.tick(wagon, 0, 750);
  const gate = story.frame.escortGate!;
  expect(gate).toEqual({ x: 4728, y: 8828, radius: 106 });
  expect(story.tick(gate, 16, 16)).toBeUndefined();
  simulator.step(16, { moveX: 0, moveY: 0 });
  expect(simulator.getState().monsters.length).toBeGreaterThanOrEqual(15);
  const snapshot = decodeRunSnapshot(encodeRunSnapshot(simulator.toSnapshot(1)))!;
  expect(snapshot.glastRoute).toMatchObject({ phase: 'escort', deadlineMs: 180000 });
  expect(canCaptureRun({ stage: snapshot.stage, characterId: 'hero', state: 'playing',
    dead: false, settled: false, story: true })).toBe(true);
  expect(isRunSnapshotV1({ ...snapshot, glastRoute: undefined })).toBe(false);
  expect(isRunSnapshotV1({ ...snapshot, glastRoute: { ...snapshot.glastRoute, deadlineMs: 200000 } })).toBe(false);
  expect(isRunSnapshotV1({ ...snapshot, stage: 'glast_heim' })).toBe(false);
  const escort = new GlastRescueController(map, options.isWalkable);
  const restored = startExpedition(init, { ...options, story: escort }, snapshot);
  expect(escort.rescueRoute).toEqual(snapshot.glastRoute);
  expect(escort.frame.wagon?.open).toBe(1);
  for (let time = 50; time < 120000 && !escort.dialogue; time += 50) escort.tick(gate, time, 50);
  expect(escort.rescueRoute?.phase).toBe('gate');
  const command = escort.advance();
  if (command?.type !== 'boss') throw new Error('未進入決鬥。');
  expect(escort.advance()).toBeUndefined();
  restored.simulator.spawnStoryBoss(command.id, command.point.x, command.point.y);
  // 對齊獨立推進的控制器和模擬器時鐘，再驗證決鬥快照。
  escort.restore({ phase: 'duel', deadlineMs: 179000 }, 0);
  const duel = restored.simulator.toSnapshot(2);
  expect(duel.bosses).toMatchObject([{ id: 'dark_lord', hp: 190000 }]);
  expect(isRunSnapshotV1({ ...duel, bosses: [] })).toBe(false);
  const ending = new GlastRescueController(map, options.isWalkable);
  const final = startExpedition(init, { ...options, story: ending }, decodeRunSnapshot(encodeRunSnapshot(duel))!);
  expect(final.simulator.toSnapshot(3).bosses).toHaveLength(1);
  expect(ending.rescueRoute).toEqual(duel.glastRoute);
  ending.defeated('abysmal_knight');
  expect(ending.frame.throne).toBeUndefined();
  const battle = final.simulator as DefaultBattleSimulator;
  expect(battle.monsters[0].damage).toBe(5);
  battle.applyRawDamageToMonster(battle.monsters[0], 190000, false, 'attack');
  const epilogue = battle.toSnapshot(4);
  expect(epilogue.mvpsKilled).toContain('dark_lord');
  expect(epilogue.runCards).toEqual([]);
  expect(isRunSnapshotV1(epilogue)).toBe(true);
  expect(isRunSnapshotV1({ ...epilogue, mvpsKilled: [] })).toBe(false);
  expect(ending.frame.throne).toBe(true);
  expect(ending.advance()).toEqual({ type: 'complete' });
  expect(ending.advance()).toBeUndefined();
  expect(ending.finished).toBe(true);
});

it('逾時判負，救援跳過必須另有正式角色已完成，本人也須符合門檻', () => {
  const story = new GlastRescueController(map, options.isWalkable);
  const { simulator } = startExpedition(prepareExpedition(config)!, { ...options, story });
  story.restore({ phase: 'escort', princess: { x: 4704, y: 2628 }, deadlineMs: 10 }, 0);
  simulator.step(16, { moveX: 0, moveY: 0 });
  expect(simulator.getState().summary?.victory).toBe(false);
  const other = { ...character, id: 'other', glastRescued: true };
  expect(skippedStoryRewards([character], 'hero', config.stageId, {})).toBeUndefined();
  expect(skippedStoryRewards([hero, other], 'hero', config.stageId, {})).toBeUndefined();
  const roster = [character, other];
  const rewards = skippedStoryRewards(roster, 'hero', config.stageId, {})!;
  const input = { roster, characterId: 'hero', stash: config.stash, pets: parsePetCollection({}),
    cosmetics: parseCosmeticCollection({}), mode: RunMode.Expedition, settledIds: new Set<string>(),
    now: 0, makeUid: () => 'gear', rewards };
  expect(planRunSettlement(input)?.roster[0].glastRescued).toBe(true);
  const hunt = { ...rewards, stage: 'glast_heim', skipped: false, mvps: ['dark_lord'] };
  expect(planRunSettlement({ ...input, rewards: hunt })?.roster[0].glastRescued).toBeFalsy();
  expect(planRunSettlement({ ...input, rewards: { ...hunt, stage: config.stageId } })?.roster[0].glastRescued).toBe(true);
});

it('只有本人合格的救援勝利或同帳號合法跳過才能獲得相符的進階職業', () => {
  const knight = { ...character, job: 'knight' as const, promotion: 'knight' as const };
  const other = { ...knight, id: 'other', glastRescued: true, advancedJob: 'lord_knight' as const };
  const roster = [knight, other];
  const choice = { advancedJob: 'lord_knight' as const };
  expect(skippedStoryRewards([knight, { ...other, advancedJob: undefined }], 'hero', config.stageId, choice)).toBeUndefined();
  const rewards = skippedStoryRewards(roster, 'hero', config.stageId, choice)!;
  const input = { roster, characterId: 'hero', stash: config.stash, pets: parsePetCollection({}),
    cosmetics: parseCosmeticCollection({}), mode: RunMode.Expedition, settledIds: new Set<string>(),
    now: 0, makeUid: () => 'gear', rewards };
  const result = planRunSettlement(input)!.roster;
  expect(result[0]).toMatchObject({ glastRescued: true, job: 'knight', jobLevel: 50, jobExp: 0, ...choice });
  expect(skippedStoryRewards(result, 'hero', config.stageId, choice)).toBeUndefined();
  const duel = { ...rewards, skipped: false, mvps: ['dark_lord'] };
  expect(planRunSettlement({ ...input, rewards: duel })!.roster[0]).toMatchObject(choice);
  for (const invalid of [
    { ...duel, stage: 'glast_heim' }, { ...duel, completedStory: undefined }, { ...duel, win: false },
    { ...duel, mvps: [] }, { ...duel, storyChoice: { advancedJob: 'paladin' as const } },
  ]) {
    expect(planRunSettlement({ ...input, rewards: invalid })!.roster[0].advancedJob).toBeUndefined();
  }
  for (const invalid of [{ ...knight, jobLevel: 49 }, { ...knight, mvpsDefeated: [] }]) {
    const denied = planRunSettlement({ ...input, roster: [invalid], rewards: duel })!.roster[0];
    expect(denied.advancedJob).toBeUndefined();
    expect(denied.glastRescued).toBeFalsy();
  }
});
