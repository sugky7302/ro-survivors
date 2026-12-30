import { createFullTransferSave, previewTransferSave, readTransferSave } from '../../saves/transfer';
import { expect, it } from 'vitest';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '../../characters';
import {
  DEFAULT_DIFFICULTY, HUNT_LEVELS, HuntLevel, applyHuntLevel, fieldTable, huntLevel, huntRewards, normalizeDifficulty,
} from '../../difficulty';
import { HUNT_PRESETS } from '../../difficulty/difficulty.catalog';
import { normalizeAccountStash } from '../../inventory/account-stash';
import { decodeRunSnapshot, encodeRunSnapshot, isRunSnapshotV1 } from '../../saves/run-session';
import { getWorldEntryForStage } from '../../stages/world-map.catalog';
import { prepareExpedition } from './entry';
import { prepareHunt } from './hunt';
import { startExpedition } from './start';

const character = createCharacter({
  name: 'Hero', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
}, { id: 'hero', createdAt: 1, characters: [] });
const stash = normalizeAccountStash();
const entry = getWorldEntryForStage('geffen')!;
const options = { seed: 731, debugEvents: true, walkGrid: null, isWalkable: () => true };
const config = { character, stash, stageId: 'prontera', difficulty: DEFAULT_DIFFICULTY,
  expandedContent: false, resuming: false, gearScore: 0 };

it('四種預設皆可往返五項滑桿，普通為一倍，倍速不影響獎勵', () => {
  expect(HUNT_LEVELS).toEqual(['normal', 'hard', 'nightmare', 'hell6']);
  let previous = 0;
  for (const level of HUNT_LEVELS) {
    const current = applyHuntLevel({ ...DEFAULT_DIFFICULTY, pick: 2, bank: 1 }, level);
    const rewards = huntRewards(current, 3, true);
    expect(huntLevel(normalizeDifficulty({ ...current }))).toBe(level);
    expect(current).toMatchObject({ pick: 2, bank: 1 });
    expect(rewards.base).toBeGreaterThan(previous);
    for (const pace of [1, 2, 3] as const) expect(huntRewards({ ...current, pace }, 3, true)).toEqual(rewards);
    previous = rewards.base;
  }
  expect(huntRewards(DEFAULT_DIFFICULTY, 3, true)).toMatchObject({ base: 1, exp: 1, gear: 1, card: 1, jewel: 1 });
  expect(huntLevel({ ...DEFAULT_DIFFICULTY, speed: 1.13 })).toBe(HuntLevel.Custom);
});

it('正式入場拒絕無效規則，啟用四項時各自封頂', () => {
  const hard = { ...applyHuntLevel(DEFAULT_DIFFICULTY, HuntLevel.Hell6), bossUp: 1, revenge: 1, caster: 1, totem: 1 } as const;
  expect(prepareExpedition({ ...config, difficulty: hard })).toBeNull();
  expect(prepareHunt(entry, { ...hard, easy: 1 })).toBeNull();
  expect(prepareHunt(entry, { ...DEFAULT_DIFFICULTY, easy: 1 })).toBeNull();
  expect(prepareHunt(entry, { ...DEFAULT_DIFFICULTY, speed: 1.13 })).toBeNull();
  expect(prepareHunt(entry, { ...DEFAULT_DIFFICULTY, revenge: 1 })).toBeNull();
  expect(prepareHunt(entry, { ...hard, hp: 99 })).toBeNull();
  expect(huntRewards(hard, 3, false).bonus).toBeCloseTo(0.6);
  expect(prepareHunt(entry, hard)?.rewards).toMatchObject({
    bonus: 0.8, gear: 3.5, exp: 3, card: 2.5, jewel: 3, saturated: true,
  });
});

it('實際開局保存入口與亂數，跨偏好續玩不重抽，過新或重複規則快照被拒絕', () => {
  const difficulty = { ...applyHuntLevel(DEFAULT_DIFFICULTY, HuntLevel.Hell6), revenge: 1, pace: 3 } as const;
  const init = { ...config, stageId: entry.stageId, difficulty, hunt: prepareHunt(entry, difficulty)! };
  const original = startExpedition(init, options);
  original.simulator.step(16, { moveX: 0, moveY: 0 });
  const snap = original.simulator.toSnapshot(100);
  const { selection } = snap.hunt!;
  expect(selection).toMatchObject({ entryId: 'hunt_geffen', regionId: 'geffen', floorId: 'field',
    stageId: 'geffen', level: 'hell6', modifiers: ['revenge'] });
  const decoded = decodeRunSnapshot(encodeRunSnapshot(snap))!;
  expect(decoded.hunt).toEqual(snap.hunt);
  const restored = startExpedition({ ...init, difficulty: DEFAULT_DIFFICULTY, hunt: undefined }, { ...options, seed: 9 }, decoded);
  expect(restored.state.difficulty).toMatchObject(difficulty);
  expect(restored.simulator.toSnapshot(101).hunt).toEqual(snap.hunt);
  for (const bad of [{ modifiers: ['revenge', 'revenge'] }, { version: 2 }, { floorId: 'camp' }, { level: 'normal' }]) {
    expect(isRunSnapshotV1({ ...snap, hunt: { ...snap.hunt, selection: { ...selection, ...bad } } })).toBe(false);
  }
  expect(isRunSnapshotV1({ ...snap, hunt: { ...snap.hunt, rng: undefined } })).toBe(false);
  const old = startExpedition(init, options, { ...decoded, hunt: undefined });
  expect(old.simulator.toSnapshot(102).hunt).toBeUndefined();
});

it('舊地獄與自訂快照保留原始倍率、誓約及掉落表，但不能當作新局設定', () => {
  const init = { ...config, stageId: entry.stageId, hunt: prepareHunt(entry, DEFAULT_DIFFICULTY)! };
  const snapshot = startExpedition(init, options).simulator.toSnapshot(100);
  const original = snapshot.hunt!;
  const tables = [['hell1', 3], ['hell2', 3], ['hell3', 3], ['hell4', 4], ['hell5', 4], ['custom', 1]] as const;
  for (const [level, table] of tables) {
    const preset = level === 'custom' ? { ...DEFAULT_DIFFICULTY, speed: 1.13 } : HUNT_PRESETS[level];
    const difficulty = { ...preset, revenge: 1, pace: 3 } as const;
    expect(prepareHunt(entry, difficulty)).toBeNull();
    const selection: typeof original.selection = { ...original.selection, level, modifiers: ['revenge'] };
    const hunt = { ...original, selection };
    const decoded = decodeRunSnapshot(encodeRunSnapshot({ ...snapshot, difficulty, hunt }))!;
    const run = startExpedition({ ...init, hunt: undefined }, options, decoded);
    const saved = run.simulator.toSnapshot(101);
    expect(saved.hunt).toEqual(hunt);
    expect(saved.difficulty).toMatchObject(difficulty);
    expect(fieldTable(saved.hunt!.selection.level)).toBe(table);
    const wrongLevel = { ...hunt, selection: { ...selection, level: 'hell6' } };
    expect(isRunSnapshotV1({ ...snapshot, difficulty, hunt: wrongLevel })).toBe(false);
  }
});

it('隔離的職業試玩沿用指定強度，正式出征不能用同一組自訂設定', () => {
  const difficulty = { count: 2.6, damage: 1.2, hp: 2.5, speed: 1.25, events: 1.4 };
  const input = { ...config, difficulty, stageId: 'byalan', gearScore: 999,
    character: { ...character, level: 90, jobLevel: 30, promotion: 'knight' as const } };
  expect(prepareExpedition(input)).toBeNull();
  expect(prepareExpedition({ ...input, talentTrial: true })).toMatchObject({
    difficulty, hunt: { selection: { level: HuntLevel.Custom } },
  });
});

it('新手狩獵透過正式入口鎖定難度，續玩不沿用這次偏好', () => {
  expect(prepareExpedition(config)).toMatchObject({
    hunt: { selection: { level: HuntLevel.Normal } }, fieldDiscoveryRules: 1,
  });
  expect(prepareExpedition({ ...config, resuming: true })?.hunt).toBeUndefined();
});

/** 透過正式普攻擊殺指定魔物，截取該步產生的獎勵與下一次亂數。 */
function defeatCoco(run: ReturnType<typeof startExpedition>) {
  const { simulator, state } = run;
  const enemy = simulator.spawnTestMonster({
    defId: 'coco', x: state.player.x + 55, y: state.player.y - 26, hp: 1, bornAtSec: -1,
    statuses: { stunMs: 10000 },
  });
  // ASPD 150 首次動作需一秒，另留彈道或近戰延遲時間。
  for (let i = 0; i < 100; i++) {
    simulator.step(16, { moveX: 0, moveY: 0 });
    if (simulator.drainEvents().some(event => event.type === 'monster_die' && event.monsterId === enemy)) {
      const saved = simulator.toSnapshot(200);
      return { drops: saved.pickups, earned: saved.charExp, rng: saved.hunt?.rng };
    }
  }
  throw new Error('未能透過普攻擊殺可可。');
}

it('同一種子在實戰與跨倍速偏好續玩中得到相同獎勵，角色經驗只乘一次', () => {
  const difficulty = applyHuntLevel(DEFAULT_DIFFICULTY, HuntLevel.Hell6);
  const init = { ...config, stageId: entry.stageId, difficulty, hunt: prepareHunt(entry, difficulty)!,
    standaloneBalanceRules: true, expansionGearRules: true };
  const run = startExpedition(init, options);
  const saved = run.simulator.toSnapshot(100);
  const continued = startExpedition({ ...init, difficulty: { ...DEFAULT_DIFFICULTY, pace: 3 }, hunt: undefined },
    { ...options, seed: 51 }, saved);
  const result = defeatCoco(run);
  expect(result.drops?.length).toBeGreaterThan(0);
  expect(defeatCoco(continued)).toEqual(result);
  const regular = defeatCoco(startExpedition({
    ...init, difficulty: DEFAULT_DIFFICULTY, hunt: prepareHunt(entry, DEFAULT_DIFFICULTY)!,
  }, options));
  expect(regular.earned.base).toBeGreaterThan(0);
  expect(result.earned.base).toBeCloseTo(regular.earned.base! * 2.5);
  expect(result.earned.job).toBeCloseTo(regular.earned.job! * 2.5);
});

it('注入無法擷取狀態的亂數時，拒絕產生無法重現的狩獵快照', () => {
  const run = startExpedition({ ...prepareExpedition(config)!, rng: () => 0.42 }, options);
  expect(() => run.simulator.toSnapshot(0)).toThrow('狩獵快照需要可保存的亂數來源');
});

it('T56 完整備份保留狩獵快照，相容匯出移除單機欄位且不修改原局', () => {
  const snap = startExpedition(prepareExpedition(config)!, options).simulator.toSnapshot(0);
  const key = 'ro-survivors.run.v1.hero';
  const entries = new Map([[key, encodeRunSnapshot(snap)], ['ro-survivors.characters.v1', JSON.stringify([character])]] as const);
  const now = new Date(0);
  const full = readTransferSave(JSON.stringify(createFullTransferSave(entries, now)));
  expect(full.data[key]).toMatchObject({ hunt: snap.hunt, fieldDiscoveryRules: 1 });
  const legacy = previewTransferSave(entries, now).save;
  expect(legacy.data[key]).toMatchObject({ stage: 'prontera' });
  expect(legacy.data[key]).not.toHaveProperty('hunt');
  expect(legacy.data[key]).not.toHaveProperty('fieldDiscoveryRules');
  expect(decodeRunSnapshot(entries.get(key)!)?.hunt).toEqual(snap.hunt);
});

it.each(['maze', 'orc_village'])('%s 的新舊狩獵局編碼後仍沿用原版本與掉落亂數', stageId => {
  const hunt = prepareHunt(getWorldEntryForStage(stageId, true)!, DEFAULT_DIFFICULTY)!;
  const init = { ...config, stageId, expandedContent: true, hunt };
  for (const version of [1, 2] as const) {
    const original = startExpedition({ ...init, hunt: { ...hunt, selection: { ...hunt.selection, version } } }, options);
    const snap = original.simulator.toSnapshot(100);
    const decoded = decodeRunSnapshot(encodeRunSnapshot(snap))!;
    expect(decoded.hunt?.selection.version).toBe(version);
    const restored = startExpedition({ ...init, hunt: undefined }, options, decoded);
    expect(restored.simulator.toSnapshot(101).hunt).toEqual(snap.hunt);
  }
});

it('斐揚森林續玩維持原狩獵版本，新局才啟用苔燈菇分流', () => {
  const stageId = 'payon';
  const freshHunt = prepareHunt(getWorldEntryForStage(stageId)!, DEFAULT_DIFFICULTY)!;
  expect(freshHunt.selection.version).toBe(2);
  const init = { ...config, stageId, hunt: freshHunt };
  const flag = { waveState: { script: { payonMossLantern: true } } };
  for (const version of [1, 2] as const) {
    const run = startExpedition({ ...init, hunt: { ...freshHunt, selection: { ...freshHunt.selection, version } } }, options);
    run.simulator.step(16, { moveX: 0, moveY: 0 });
    const saved = decodeRunSnapshot(encodeRunSnapshot(run.simulator.toSnapshot(100)))!;
    const resumed = startExpedition({ ...init, hunt: undefined }, { ...options, seed: 9 }, saved);
    expect(resumed.simulator.toSnapshot(101).hunt).toEqual(saved.hunt);
    expect(resumed.simulator.toSnapshot(101).hunt?.selection.version).toBe(version);
    if (version === 2) expect(resumed.simulator).toMatchObject(flag);
    else expect(resumed.simulator).not.toMatchObject(flag);
  }
  const withoutHunt = startExpedition(init, options).simulator.toSnapshot(100);
  const legacy = startExpedition(init, options, { ...withoutHunt, hunt: undefined });
  expect(legacy.simulator).not.toMatchObject(flag);
});
