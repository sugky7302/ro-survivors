import { describe, expect, it } from 'vitest';

import {
  RUN_SNAPSHOT_STAGES, RunReturnHub, canCaptureRun, captureRunSnapshot, decodeRunSnapshot, discardedRunResult, encodeRunSnapshot,
  festivalBallsFromSnapshot, isRunStage, restoreRunSnapshot, runSnapshotKey,
} from './index';
import type { RunSnapshotCapture } from './index';

const capture: RunSnapshotCapture = {
  stage: 'prontera', time: 60.5, level: 4, kills: 5, zeny: 30, chestsOpened: 2,
  player: { x: 12, y: -25 }, charExp: { base: 28, job: 8 },
  weapons: [{ id: 'bash', history: [] }], slots: [], passives: [], passiveRank: [],
  runItems: new Map([['item-a', { vals: [1, 2] }]]), runLoot: [], runCards: [], bosses: [], pickups: [],
  killsBy: new Map([['poring', 5]]), dmgLog: new Map([['bash', new Map([['poring', 50]])]]),
  dmgSince: new Map([['bash', 10]]), dmgMax: new Map([['bash', 20]]), difficulty: { id: 'normal' },
};
const conditions = { characterId: 'char-1', stage: 'prontera', state: 'playing', dead: false, settled: false };

describe('局內快照規則', () => {
  it('核對關卡 ID、快照鍵與可儲存狀態', () => {
    expect(RUN_SNAPSHOT_STAGES).toHaveLength(23);
    expect(isRunStage('geffen_dungeon')).toBe(true);
    expect(isRunStage('ant_nest')).toBe(true);
    expect(isRunStage('pyramid')).toBe(true);
    expect(isRunStage('maze')).toBe(true);
    expect(isRunStage('orc_village')).toBe(true);
    expect(isRunStage('toy_factory')).toBe(true);
    expect(isRunStage('deep_tide_rift')).toBe(true);
    expect(isRunStage('mvp_arena')).toBe(true);
    expect(isRunStage('endless')).toBe(false);
    expect(runSnapshotKey('char-1')).toBe('ro-survivors.run.v1.char-1');
    expect(() => runSnapshotKey('char/1')).toThrow();
    expect(canCaptureRun(conditions)).toBe(true);
    for (const changes of [
      { stage: 'sunken_story' }, { stage: 'endless' }, { characterId: 'dev' },
      { state: 'over' }, { coop: true }, { dead: true }, { settled: true }, { endless: true },
    ]) {
      expect(canCaptureRun({ ...conditions, ...changes })).toBe(false);
    }
  });

  it('序列化並還原物品、擊殺和傷害 Map，保留 v1 進度', () => {
    const snapshot = captureRunSnapshot(capture, 500);
    const decoded = decodeRunSnapshot(encodeRunSnapshot(snapshot));
    if (!decoded) throw new Error('無法解讀有效的快照。');
    expect(decoded).toMatchObject({ v: 1, savedAt: 500, stage: 'prontera', difficulty: { id: 'normal' } });
    const restored = restoreRunSnapshot(decoded);
    expect(restored.runItems).toEqual(capture.runItems);
    expect(restored.runItems).not.toBe(capture.runItems);
    expect(restored.killsBy).toEqual(capture.killsBy);
    expect(restored.dmgLog).toEqual(capture.dmgLog);
    expect(restored.dmgSince).toEqual(capture.dmgSince);
    expect(restored.dmgMax).toEqual(capture.dmgMax);
  });

  it('擷取與還原都會複製巢狀資料，並拒絕裝備欄指向不存在的實例', () => {
    const gear = [{ uid: 'gear-1', cards: [1] }];
    const affixLoadout = { equipped: { weapon: 'gear-1' }, gear };
    const saved = captureRunSnapshot({ ...capture, affixLoadout }, 500);
    const restored = restoreRunSnapshot(saved);
    gear[0]!.cards.push(2);
    expect(saved.affixLoadout?.gear[0]?.['cards']).toEqual([1]);
    expect(restored.snapshot.affixLoadout?.gear[0]).not.toBe(saved.affixLoadout?.gear[0]);
    expect(decodeRunSnapshot(encodeRunSnapshot(saved))?.affixLoadout).toEqual(saved.affixLoadout);
    expect(decodeRunSnapshot(JSON.stringify({ ...saved, affixLoadout: { ...affixLoadout, gear: [] } }))).toBeNull();
  });

  it('兩種南門副本往返保留據點。舊快照缺省，無盡之塔拒絕南門回程。', () => {
    for (const stage of ['louyang', 'mvp_arena']) {
      const snapshot = captureRunSnapshot({ ...capture, stage }, 500);
      expect(decodeRunSnapshot(encodeRunSnapshot(snapshot))?.returnHub).toBeUndefined();
      const current = { ...snapshot, returnHub: RunReturnHub.SouthGate };
      expect(decodeRunSnapshot(encodeRunSnapshot(current))?.returnHub).toBe(RunReturnHub.SouthGate);
      expect(decodeRunSnapshot(JSON.stringify({ ...current, returnHub: 'invalid' }))).toBeNull();
      expect(decodeRunSnapshot(JSON.stringify({ ...current, stage: 'endless', cheat: { commands: ['god'] } })))
        .toBeNull();
    }
  });

  it('回退尚未完成的開箱費用，並保留已產生的選牌', () => {
    const chest = { levelUp: true, openingChest: true, bankOpen: false, openingCost: 15 };
    expect(captureRunSnapshot(capture, 500, chest)).toMatchObject({ zeny: 45, chestsOpened: 1 });
    expect(captureRunSnapshot(capture, 500, { ...chest, hand: { chest: ['choice-a'] } }))
      .toMatchObject({ zeny: 30, chestsOpened: 2, hand: { chest: ['choice-a'] } });
    const level = { ...chest, openingChest: false, hand: { level: ['choice-b'] } };
    expect(captureRunSnapshot(capture, 500, level).hand).toBeUndefined();
    expect(captureRunSnapshot({ ...capture, pendingLevelUps: 1 }, 500, level).hand).toEqual(level.hand);
  });

  it('續玩保留獨立目標數版本，缺省與無效版本各自維持舊格式及拒絕行為', () => {
    const snapshot = captureRunSnapshot(capture, 500);
    expect(decodeRunSnapshot(encodeRunSnapshot(snapshot))?.multiTargetRules).toBeUndefined();
    const current = { ...snapshot, skillAtomsRules: 4, multiTargetRules: 1 } as const;
    expect(decodeRunSnapshot(encodeRunSnapshot(current))).toMatchObject({ skillAtomsRules: 4, multiTargetRules: 1 });
    expect(decodeRunSnapshot(JSON.stringify({ ...snapshot, multiTargetRules: 2 }))).toBeNull();
  });

  it('拒絕無效的關卡、物品結構或 JSON 資料鍵', () => {
    const snapshot = captureRunSnapshot(capture, 500);
    expect(decodeRunSnapshot(JSON.stringify({ ...snapshot, stage: 'unknown' }))).toBeNull();
    expect(decodeRunSnapshot(JSON.stringify({ ...snapshot, runItems: [['item-a', {}]] }))).toBeNull();
    const unsafe = encodeRunSnapshot(snapshot).replace('"v":1', '"v":1,"__proto__":{}');
    expect(decodeRunSnapshot(unsafe)).toBeNull();
  });

  it('補齊舊節慶球，並將捨棄快照結算為未通關', () => {
    const festival = captureRunSnapshot({ ...capture, stage: 'louyang', killsBy: new Map([
      ['rice_cake_boy', 1], ['spring_rabbit', 1], ['bacsojin', 1], ['poring', 20],
    ]) }, 500);
    expect(festivalBallsFromSnapshot(festival)).toEqual([0, 1]);
    expect(festivalBallsFromSnapshot({ ...festival, killsBy: [['spring_rabbit', 1]] })).toEqual([]);
    expect(festivalBallsFromSnapshot({ ...festival, runBalls: [2, 2, 3] })).toEqual([2, 2]);
    expect(discardedRunResult(festival)).toMatchObject({ time: 60.5, win: false, baseExp: 28, jobExp: 8, balls: [0, 1] });
  });

  it('舊 Angular 快照保留未拾取的球，原作與新版快照的地面球只計一次', () => {
    const festival = captureRunSnapshot({ ...capture, stage: 'louyang', runBalls: [0, 2], pickups: [
      { kind: 'ball', x: 1, y: 1, ball: 0, ref: 0 },
      { kind: 'ball', x: 2, y: 2, ball: 2, value: 2, ref: 0 },
      { kind: 'ball', x: 3, y: 3, ball: 1, value: 1 },
      { kind: 'ball', x: 4, y: 4, ball: 6, value: 6 },
    ] }, 500);
    expect(festivalBallsFromSnapshot(festival)).toEqual([0, 2, 1]);
    expect(discardedRunResult(festival).balls).toEqual([0, 2, 1]);
  });
});
