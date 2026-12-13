import { describe, expect, it, vi } from 'vitest';
import { createLcg } from '@engine';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '../characters';
import { parseCosmeticCollection } from '../cosmetics';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { normalizeAccountStash } from '../inventory/account-stash';
import { parsePetCollection } from '../pets';
import { planRunSettlement } from '../progression/run-settlement';
import { BOSS_TREE_RULES, decodeRunSnapshot, encodeRunSnapshot } from '../saves/run-session';
import { canSaveBattle, checkpointDue, RunMode, shouldConsumeSnapshot } from '../saves/run-session/checkpoint';
import { TowerPlayback } from './endless-tower/playback';
import { TowerRecorder } from './endless-tower/recording';
import type { LocalTowerReplay } from './endless-tower/tower.types';
import { resolveExpeditionStart, startExpedition } from './expedition/start';
import { DEFAULT_DUMMY_SETUP } from './training/training-tools';
import { practiceCommand, practiceIntent } from './training/practice-controls';
import { clonePracticeConfig, practiceBattleConfig } from './training/practice-config';

const character = createCharacter({
  name: 'Hero', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
}, { id: 'hero', createdAt: 1, characters: [] });
const stash = normalizeAccountStash();
const config = { character, stash, stageId: 'prontera', difficulty: DEFAULT_DIFFICULTY };
const options = { seed: 43, debugEvents: false, walkGrid: null, isWalkable: () => true };
const tower = { ...config, stageId: 'endless', towerStartFloor: 1, towerMaxFloor: 10 };
const recording: LocalTowerReplay = {
  id: 'local', characterId: character.id, characterName: character.name, job: character.job,
  startedAt: 1, startFloor: 1, maxFloor: 10, floorReached: 1, score: 0, seed: 34,
  bossTreeRules: BOSS_TREE_RULES, totalTicks: 12, runs: [{ moveX: 1, moveY: 0, ticks: 12 }], picks: [],
  build: { level: 1, jobLevel: 1, stats: {}, talents: {}, skills: [], towerUps: {}, equippedItemIds: [] },
};

describe('正式單局與快照', () => {
  it('從續玩的波次時間起每十秒檢查一次。手動離場不需等待十秒', () => {
    expect(checkpointDue(22_499, 12_500)).toBe(false);
    expect(checkpointDue(22_500, 12_500)).toBe(true);
    const live = { characterId: 'hero', stage: 'prontera', state: 'running', dead: false, settled: false };
    expect(canSaveBattle(live, RunMode.Expedition)).toBe(true);
    expect(canSaveBattle({ ...live, settled: true }, RunMode.Expedition)).toBe(false);
    expect(canSaveBattle({ ...live, endless: true }, RunMode.Expedition)).toBe(false);
    expect(canSaveBattle({ ...live, endless: true, cheated: true }, RunMode.Expedition)).toBe(true);
  });

  it('劇情結算確認讀入的快照身分。舊快照須同時相符兩個時間', () => {
    const saved = { ...startExpedition(config, options).simulator.toSnapshot(123), stage: 'sunken_story' };
    expect(shouldConsumeSnapshot(false)).toBe(true);
    expect(shouldConsumeSnapshot(true, undefined, saved)).toBe(false);
    expect(shouldConsumeSnapshot(true, saved, { ...saved })).toBe(true);
    expect(shouldConsumeSnapshot(true, saved, { ...saved, time: saved.time + 1 })).toBe(false);
    expect(shouldConsumeSnapshot(true, saved, { ...saved, savedAt: 456 })).toBe(false);
    expect(shouldConsumeSnapshot(true, saved, { ...saved, runId: 'new' })).toBe(false);
    const current = { ...saved, runId: 'same' };
    expect(shouldConsumeSnapshot(true, current, { ...current, savedAt: 456 })).toBe(true);
    expect(shouldConsumeSnapshot(true, current, { ...current, stage: 'prt_castle' })).toBe(false);
    expect(shouldConsumeSnapshot(true, current, { ...current, runId: 'other' })).toBe(false);
  });

  it.each(['lcg', 'mulberry32'])('續玩沿用已保存的 %s 亂數位置，忽略本次入場的新種子', mode => {
    // 只有已支援技能原子的技能或活躍首領才會保存亂數游標。
    const mage = { ...config, character: { ...character, job: 'mage' as const }, testInitialSkills: ['firebolt'] };
    const init = mode === 'lcg' ? { ...mage, rng: createLcg(options.seed) } : mage;
    const { simulator } = startExpedition(init, options);
    for (let i = 0; i < 100; i++) simulator.step(1000 / 60, { moveX: 1, moveY: 0 });
    const snapshot = decodeRunSnapshot(encodeRunSnapshot(simulator.toSnapshot(123)))!;
    expect(snapshot.skillAtomState).toMatchObject({ rng: { mode, state: expect.any(Number) } });
    const restored = startExpedition(mage, { ...options, seed: 99 }, snapshot);
    expect(restored.state.wave.elapsedMs).toBe(Math.round(snapshot.time * 1000));
    const previous = snapshot.skillAtomState as { rng: unknown };
    expect(restored.simulator.toSnapshot(456).skillAtomState).toMatchObject({ rng: previous.rng });
  });

  it('拒絕遺失、損壞或跨關卡續玩，也拒絕覆蓋既有進度', () => {
    const request = { stageId: 'prontera', wantsResume: true, replayRequested: false };
    const snapshot = startExpedition(config, options).simulator.toSnapshot(1);
    const read = { state: 'ok' as const, snapshot };
    expect(resolveExpeditionStart({ ...request, read })).toMatchObject({ ok: true, snapshot });
    expect(resolveExpeditionStart({ ...request, read, stageId: 'geffen' }).ok).toBe(false);
    expect(resolveExpeditionStart({ ...request, read, wantsResume: false }).ok).toBe(false);
    expect(resolveExpeditionStart({ ...request, read: { state: 'invalid', snapshot: null } }))
      .toEqual({ ok: false, reason: 'unreadable' });
    expect(resolveExpeditionStart({ ...request, read: { state: 'empty', snapshot: null } }))
      .toEqual({ ok: false, reason: 'missing' });
    expect(resolveExpeditionStart({ ...request, read: { ...read, snapshot: { ...snapshot, bossTreeRules: 0 } } }))
      .toEqual({ ok: false, reason: 'boss-expired' });
  });
});

describe('塔樓錄製與播放', () => {
  it('重播優先於快照。拒絕遺失紀錄及不相容的詞綴規則', () => {
    const request = { stageId: 'endless', replayRequested: true, wantsResume: true,
      read: { state: 'invalid' as const, snapshot: null } };
    expect(resolveExpeditionStart(request).ok).toBe(false);
    expect(resolveExpeditionStart({ ...request, replay: recording })).toEqual({ ok: true, requestedFloor: 1 });
    expect(resolveExpeditionStart({ ...request, replay: { ...recording, skillLevelAffixRules: 1 } }))
      .toEqual({ ok: false, reason: 'replay-newer' });
  });

  it.each([undefined, 30, 60] as const)('依錄製頻率 %s 推進，倒轉重播重現同一位置', tickRate => {
    const replay = { ...recording, tickRate };
    const run = startExpedition(tower, { ...options, replay });
    const playback = new TowerPlayback(replay, run.simulator, run.base, run.state);
    playback.advance(1, 60);
    expect(playback.tick).toBe(tickRate === 60 ? 1 : 0);
    const first = playback.seek(8);
    expect(first.wave.elapsedMs).toBe(Math.round(8 * 1000 / (tickRate ?? 30)));
    const snapshot = run.simulator.toSnapshot(123);
    playback.seek(-1);
    expect(playback.consumedPicks).toBe(0);
    expect(playback.tick).toBe(0);
    expect(playback.remainder).toBe(0);
    const second = playback.seek(8);
    expect([second.player.x, second.player.y]).toEqual([first.player.x, first.player.y]);
    expect(run.simulator.toSnapshot(123)).toEqual(snapshot);
    playback.seek(100);
    expect(playback.tick).toBe(replay.totalTicks);
  });

  it('首播依錄製版本分別套用怪物池、原生遭遇與怪物縮放', () => {
    const replay = { ...recording, nativeEncounterRules: 1 as const };
    const { simulator } = startExpedition(tower, { ...options, replay });
    const snapshot = simulator.toSnapshot(123);
    expect(snapshot.stageMixPoolRules).toBeUndefined();
    expect(snapshot.nativeEncounterRules).toBe(1);
    expect(snapshot.monsterScalingRules).toBeUndefined();
  });

  it('倒轉後重新套用對應步數的選卡，後續步數不重複選取', () => {
    const replay = { ...recording, picks: [{ tick: 0, choiceIndex: 1 }] };
    const { simulator, base, state } = startExpedition(tower, { ...options, replay });
    const choose = vi.spyOn(simulator, 'choosePickerOption').mockReturnValue(state);
    // 固定首步出現選卡，避免測試依賴掉落及升級的機率。
    const picker = { ...state, phase: 'picker' as const };
    const playback = new TowerPlayback(replay, simulator, base, picker);
    playback.seek(2);
    expect(playback.consumedPicks).toBe(1);
    expect(choose.mock.calls).toEqual([[1]]);
    vi.spyOn(simulator, 'init').mockReturnValueOnce(picker);
    playback.seek(0);
    expect(playback.consumedPicks).toBe(0);
    playback.seek(2);
    expect(choose.mock.calls).toEqual([[1], [1]]);
  });

  it('同方向合併步數，保留選卡順序且結算只產生一次錄製資料', () => {
    const { simulator, base } = startExpedition(tower, options);
    const recorder = new TowerRecorder(43, 100, 60);
    recorder.move(1, 0);
    recorder.choose(2);
    recorder.move(1, 0);
    const capture = () => undefined;
    expect(recorder.finish(base, simulator.getState(), capture)).toBeUndefined();
    simulator.abort();
    const state = simulator.getState();
    expect(recorder.finish(base, state, capture)).toMatchObject({
      totalTicks: 2, runs: [{ moveX: 1, moveY: 0, ticks: 2 }], picks: [{ tick: 1, choiceIndex: 2 }],
    });
    expect(recorder.finish(base, state, capture)).toBeUndefined();
  });
});

describe('訓練與重播隔離', () => {
  const practice = practiceBattleConfig(clonePracticeConfig(character, stash, parsePetCollection({}), {}, true));
  const idle = { moveX: 0, moveY: 0 };

  it('拒絕訓練局載入正式存檔、重播或改用其他關卡', () => {
    const formal = startExpedition(config, options).simulator;
    expect(() => startExpedition(practice, options, formal.toSnapshot())).toThrow();
    expect(() => startExpedition(practice, { ...options, replay: recording })).toThrow();
    expect(() => startExpedition({ ...practice, stageId: 'endless' }, options)).toThrow();
    expect(practiceCommand(formal, { kind: 'lv', amount: 50 })).toBe('training.status.unavailable');
    expect(formal.getState().player.level).toBe(1);
  });

  it('擊殺只留下實戰傷害，下一步在同一位置重生，不產生波次與獎勵', () => {
    const { simulator, state } = startExpedition(practice, options);
    const first = simulator.step(16, idle).monsters[0]!;
    expect(first.defId).toBe('poring');
    practiceCommand(simulator, { kind: 'kill' });
    const next = simulator.step(16, idle);
    expect(next.monsters).toHaveLength(1);
    expect(next.monsters[0]).toMatchObject({ x: first.x, y: first.y });
    expect(next.monsters[0]!.id).not.toBe(first.id);
    practiceCommand(simulator, { kind: 'time', amount: 3600 });
    for (let i = 0; i < 120; i++) simulator.step(16, idle);
    const after = simulator.getState();
    expect(after.damageLog.some(row => row.totalDamage > 0)).toBe(true);
    expect(after.wave).toMatchObject({ kills: 0, nextBossId: null });
    expect(after.monsters).toHaveLength(1);
    expect(after.player.exp).toBe(0);
    expect(after.player.hp).toBe(state.player.hp);
    expect(after.loot).toEqual(state.loot);
    expect(after.pickups).toHaveLength(0);
    expect(after.phase).toBe('running');
  });

  it('只在有效模擬步替換訓練靶。暫停、清除與下一場訓練彼此隔離', () => {
    const { simulator } = startExpedition(practice, options);
    simulator.step(16, idle);
    simulator.setPaused(true);
    const setup = { ...DEFAULT_DUMMY_SETUP, hp: 1234 };
    expect(practiceIntent(simulator, { type: 'replaceDummies', count: 20, setup })).toBe('training.status.queued');
    expect(simulator.step(16, idle).monsters).toHaveLength(1);
    simulator.setPaused(false);
    const targets = simulator.step(16, idle).monsters;
    expect(targets).toHaveLength(20);
    expect(targets.every(target => target.maxHp === setup.hp)).toBe(true);
    expect(practiceIntent(simulator, { type: 'updateDummies', setup: { ...setup, defense: 2 } })).toBe('training.status.targets');
    practiceIntent(simulator, { type: 'clearDummies' });
    expect(simulator.step(16, idle).monsters).toHaveLength(0);
    expect(startExpedition(practice, options).simulator.step(16, idle).monsters).toHaveLength(1);
  });

  it('只複製訓練角色已穿戴的裝備，變更複本不影響正式角色', () => {
    const inventory = ['worn', 'stored'].map(uid => ({ uid, itemId: 1104, cards: [null] }));
    const source = { ...character, equipped: { weapon: 'worn' } };
    const local = clonePracticeConfig(source, { ...stash, inventory }, parsePetCollection({}), {}, true);
    expect(local.mode).toBe(RunMode.Training);
    expect(local.stash.inventory.map(item => item.uid)).toEqual(['worn']);
    expect(local.stash.inventory[0]).not.toBe(inventory[0]);
    expect(local.character.stats).not.toBe(source.stats);
    expect(local.character.equipped).not.toBe(source.equipped);
  });

  it.each([RunMode.Training, RunMode.Replay])('%s 不可寫入快照或產生永久獎勵', mode => {
    const makeUid = vi.fn(() => 'gear');
    expect(canSaveBattle({
      characterId: 'hero', stage: 'prontera', state: 'running', dead: false, settled: false, cheated: true,
    }, mode)).toBe(false);
    expect(planRunSettlement({
      mode, characterId: 'hero', roster: [character], stash, pets: parsePetCollection({}),
      cosmetics: parseCosmeticCollection({}), settledIds: new Set(), now: 0, makeUid,
      rewards: { stage: 'prontera', win: true, level: 1, kills: 1, baseExp: 2, jobExp: 2, time: 1,
        gear: [{ id: 1104 }], cards: [], eggs: [] },
    })).toBeUndefined();
    expect(makeUid).not.toHaveBeenCalled();
  });
});
