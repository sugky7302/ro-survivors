import { expect, it } from 'vitest';
import { isWalkableCell } from '@engine';
import { prepareExpedition } from '../modes/expedition/entry';
import { initialStats } from '../characters/character-growth.rules';
import { createStarterGear } from '../equipment/loadouts/job-equipment';
import { getEquipmentById } from '../equipment/equipment.rules';
import type { JobId } from '../jobs';
import { DEFAULT_CHARACTER_LOOK, createCharacter, characterJob } from '../characters/character.rules';
import { DEFAULT_DIFFICULTY, HUNT_PRESETS } from '../difficulty/difficulty.catalog';
import { normalizeAccountStash } from '../inventory/account-stash';
import type { BattleInitConfig } from './battle-init';
import { DefaultBattleSimulator } from './battle-simulator';

const idle = { moveX: 0, moveY: 0 };

/** 固定種子，以一級角色驗證開場普攻、死亡與獎勵。 */
function trial(overrides: Partial<BattleInitConfig> = {}, job: JobId = 'swordsman', equip = false) {
  const sim = new DefaultBattleSimulator();
  const character = createCharacter(
    { job, name: '試玩', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'test', createdAt: 1, characters: [] },
  );
  const starterItems = equip ? characterJob(job)?.starterItemIds ?? [] : [];
  const inventory = starterItems.map(itemId =>
    createStarterGear(String(itemId), itemId, character.id));
  const equipped = Object.fromEntries(inventory.map(item => [getEquipmentById(item.itemId)!.slot, item.uid]));
  const config = prepareExpedition({
    character: { ...character, equipped }, stash: normalizeAccountStash({ inventory }),
    stageId: overrides.stageId ?? 'prontera', difficulty: overrides.difficulty ?? DEFAULT_DIFFICULTY,
    roomTrial: true, expandedContent: true, resuming: false, gearScore: 0,
  });
  if (!config) throw new Error('無法進入試玩');
  sim.init({ ...config, seed: 42, ...overrides });
  return sim;
}

/** 只使用正常固定步推進，避免略過死亡、清房和傷害流程。 */
function waitForClear(sim: DefaultBattleSimulator, seconds = 60): void {
  for (let i = 0; i < seconds * 20 && !sim.roomCombat?.view.cleared && !sim.summary; i++) {
    sim.stepIntermediate(50, idle);
  }
}

it.each(['swordsman', 'mage', 'archer', 'acolyte', 'thief', 'merchant', 'taekwon', 'ninja', 'gunslinger'] as const)(
  '普通難度的 %s 使用新手裝與普攻即可通過原野首房', job => {
    const sim = trial({ firstExpedition: true }, job, true);
    const entry = sim.getState();
    expect(entry.roomCombat).toMatchObject({ kind: 'fight', index: 0, cleared: false, remaining: 6 });
    expect(entry.monsters.every(m => m.defId === 'poring')).toBe(true);
    expect(entry.wave.nextBossId).toBeNull();
    expect(sim.enterRoom('boss', 3, 1).roomCombat?.kind).toBe('fight');
    waitForClear(sim, 24);
    expect(sim.roomCombat?.view.cleared).toBe(true);
    expect(sim.elapsedMs).toBeGreaterThanOrEqual(11_000);
    expect(sim.level).toBeGreaterThan(1);
    expect(sim.pendingLevelUps).toBe(0);
    expect(sim.bankedLevels).toBe(0);
    expect(sim.pendingPicker).toBeNull();
    expect(sim.kills).toBe(6);
    expect(sim.skills).toHaveLength(1);
    expect(sim.skills[0]?.isBasic).toBe(true);
    expect(sim.finishRooms().summary).toBeFalsy();
  },
);

/** 用真實擊殺流程略過輸出時間，保留每波實際的獎勵、掉落與清房判定。 */
function defeatWaves(sim: DefaultBattleSimulator): void {
  for (let i = 0; i < 320 && !sim.roomCombat?.view.cleared; i++) {
    for (const monster of [...sim.monsters]) sim.killMonster(monster);
    sim.stepIntermediate(50, idle);
  }
  expect(sim.roomCombat?.view.cleared).toBe(true);
}

it('清房回收掉落，等待時無傷害與逾時，王房確認只結算一次', () => {
  const sim = trial({ firstExpedition: true });
  sim.elapsedMs = 899_990;
  defeatWaves(sim);
  const cleared = sim.getState();
  expect(cleared.summary).toBeFalsy();
  expect(cleared.pickups).toHaveLength(0);
  expect(sim.step(50, { moveX: 1, moveY: 0 })).toMatchObject({
    wave: { elapsedMs: cleared.wave.elapsedMs }, player: { hp: cleared.player.hp, x: cleared.player.x },
  });
  const pursuit = sim.enterRoom('pursuit', 2, 3);
  expect(pursuit.monsters.some(m => m.elite)).toBe(true);
  expect(pursuit.monsters.some(m => m.defId === 'chonchon')).toBe(true);
  expect(sim.enterRoom('boss', 3, 4).roomCombat?.kind).toBe('pursuit');
  defeatWaves(sim);
  const boss = sim.enterRoom('boss', 3, 4);
  expect(boss.roomCombat).toMatchObject({ kind: 'boss', bossId: 'mastering', remaining: 1 });
  expect(boss.monsters[0]?.sprite).toBe('poring');
  expect(boss.monsters[0]?.scale).toBeGreaterThan(2);
  expect(sim.finishRooms().summary).toBeFalsy();
  defeatWaves(sim);
  expect(sim.getState().roomCombat).toMatchObject({ cleared: true, bossHp: 0 });
  expect(sim.enterRoom('pursuit', 3, 5).roomCombat?.kind).toBe('boss');
  expect(sim.getState().phase).toBe('running');
  const summary = sim.finishRooms().summary;
  expect(summary).toMatchObject({ victory: true, jobExpGained: 0, bossKills: 1, mvpsDefeated: ['mastering'] });
  expect(summary!.baseExpGained).toBeGreaterThan(0);
  expect(summary!.zenyEarned).toBeGreaterThan(0);
  expect(summary!.fieldRewards).toBeDefined();
  expect(sim.finishRooms().summary).toEqual(summary);
  expect(sim.drainEvents().filter(e => e.type === 'battle_end')).toHaveLength(1);
});

it.each(['normal', 'hard', 'nightmare', 'hell6'] as const)('難度 %s 只套用一次怪物倍率，王房不混入追兵', level => {
  const preset = HUNT_PRESETS[level];
  const sim = trial({ difficulty: { ...DEFAULT_DIFFICULTY, ...preset } });
  expect(sim.monsters.length).toBe(Math.round(2 * preset.count));
  expect(sim.monsters[0]?.hp).toBe(Math.round(12 * preset.hp));
  defeatWaves(sim);
  const boss = sim.enterRoom('boss', 3, 5);
  expect(boss.roomCombat?.bossMaxHp).toBe(Math.round(2300 * preset.hp));
  expect(boss.monsters).toHaveLength(1);
  expect(boss.monsters[0]?.damage).toBe(Math.round(8 * preset.damage));
  expect(sim.config.hunt?.selection.level).toBe(level);
});

it('跳躍鎖定預警位置，凍結延後落地，離開圈外不受傷，牆外無法走入', () => {
  const sim = trial();
  defeatWaves(sim);
  const { centerX, radius } = sim.enterRoom('boss', 3, 1).roomCombat!;
  const hp = sim.hp;
  for (let i = 0; i < 40; i++) sim.stepIntermediate(50, idle);
  const warning = sim.getState().roomCombat!.warning!;
  expect(warning.x).toBe(centerX);
  expect(sim.getState().monsters[0]?.bossElevation).toBeGreaterThan(0);
  expect(sim.useRoomItem('freeze')).toBe(true);
  expect(sim.useRoomItem('freeze')).toBe(false);
  expect(sim.useRoomItem('speed')).toBe(true);
  for (let i = 0; i < 60; i++) sim.stepIntermediate(50, { moveX: 1, moveY: 0 });
  expect(sim.playerX).toBeCloseTo(centerX + radius);
  expect(sim.getState().roomCombat?.warning).toEqual(warning);
  for (let i = 0; i < 10; i++) sim.stepIntermediate(50, idle);
  expect(sim.hp).toBe(hp);
  expect(sim.getState().roomCombat?.warning).toBeUndefined();
  expect(sim.drainEvents()).toContainEqual(expect.objectContaining({
    type: 'damage', skillId: 'roomCounter', amount: sim.roomCombat!.boss!.maxHp / 10,
  }));
  for (let i = 0; i < 40; i++) sim.stepIntermediate(50, idle);
  expect(sim.hp).toBeLessThan(hp);
  expect(sim.useRoomItem('heal')).toBe(true);
  expect(sim.hp).toBe(hp);
  expect(sim.useRoomItem('heal')).toBe(false);
});

it.each([true, false])('斐揚洞穴符印倒數歸零後，依玩家是否踩住決定召喚 %s', seal => {
  const sim = trial({ stageId: 'payon_cave' });
  defeatWaves(sim);
  sim.enterRoom('boss', 3, 1);
  expect(sim.getState().roomCombat?.bossId).toBe('moonlight');
  for (let i = 0; i < 25; i++) sim.stepIntermediate(50, idle);
  const warning = sim.getState().roomCombat?.warning!;
  expect(warning.durationMs).toBeGreaterThanOrEqual(2000);
  if (seal) sim.resolvePlayerPosition(warning.x, warning.y);
  for (let i = 0; i < 41; i++) sim.stepIntermediate(50, idle);
  expect(sim.monsters.map(m => m.defId)).toEqual(seal ? ['moonlight'] : ['moonlight', 'munak']);
  const counters = sim.drainEvents().filter(e => e.type === 'damage' && e.skillId === 'roomCounter');
  expect(counters).toHaveLength(seal ? 1 : 0);
  defeatWaves(sim);
  expect(sim.finishRooms().summary).toMatchObject({ victory: true, mvpsDefeated: ['moonlight'] });
});

it('死亡不開放過門，沿用敗北倒數與傷害紀錄', () => {
  const sim = trial();
  sim.hurtPlayer(1_000, sim.monsters[0], true);
  expect(sim.finishRooms().summary).toBeFalsy();
  expect(sim.useRoomItem('heal')).toBe(false);
  waitForClear(sim, 2);
  expect(sim.getState().summary).toMatchObject({ victory: false, outcome: 'death' });
  expect(sim.enterRoom('boss', 3, 1).phase).toBe('defeat');
});

it('重新初始化一般遠征時還原波次、首張地圖與升級選卡', () => {
  const sim = trial();
  const state = sim.init({ ...sim.config, roomTrial: undefined, firstExpedition: true });
  expect(state.roomCombat).toBeUndefined();
  expect(sim.waveState.fieldRoute).toBeDefined();
  expect(sim.useRoomItem('speed')).toBe(false);
  expect(sim.enterRoom('fight', 1, 1).roomCombat).toBeUndefined();
  sim.gainRunExp(sim.expNext + 1);
  expect(sim.getState().pendingPicker).toBeTruthy();
});

/** 固定 60 Hz，原野離開預警區，洞穴走進符印，普攻與技能由角色施放。 */
function respondToWarnings(sim: DefaultBattleSimulator): void {
  const room = sim.roomCombat!.view;
  for (let tick = 0; tick < 60 * 60 && !room.cleared && !sim.summary; tick++) {
    const warning = room.warning;
    let input = idle;
    if (warning) {
      const dx = warning.x - sim.playerX;
      const dy = warning.y - sim.playerY;
      const dist = Math.hypot(dx, dy);
      if (sim.config.stageId === 'payon_cave' && dist > 24) input = { moveX: dx / dist, moveY: dy / dist };
      if (sim.config.stageId === 'prontera' && dist < warning.radius + 8) {
        input = { moveX: warning.x > room.centerX ? -1 : 1, moveY: 0 };
      }
    }
    sim.stepIntermediate(1000 / 60, input);
  }
}

it('魔法師以 75/81 HP 與二級冰箭閃避連跳，不需其他技能或補給', () => {
  const sim = trial({ phasedSkills: true }, 'mage', true);
  for (let i = 0; i <= 3; i++) {
    if (i) {
      const level = Math.min(i, 2);
      sim.setRoomTracks([{ id: 'coldbolt', level, extraCount: 0, extraTargets: 0,
        extraBurst: level - 1, burst: level, area: 0, cooldownFactor: 1 }]);
      sim.enterRoom(i === 3 ? 'boss' : 'fight', i, 1);
    }
    if (i === 3) {
      expect(sim.stats.maxHp).toBe(81);
      sim.hp = 75;
    }
    const start = sim.elapsedMs;
    respondToWarnings(sim);
    expect(sim.roomCombat?.view.cleared).toBe(true);
    if (i === 3) {
      expect(sim.elapsedMs - start).toBeGreaterThan(20_000);
      expect(sim.elapsedMs - start).toBeLessThan(36_000);
    }
  }
  expect(sim.finishRooms().summary?.victory).toBe(true);
});

it('依含偏移與障礙的行走格分配四處開闊地，換房時清除舊速度', () => {
  const mask = new Uint8Array(160 * 160).fill(1);
  const grid = { width: 160, height: 160, cellSize: 32, originX: 80, originY: 40, mask };
  for (let i = 0; i < 160; i++) mask[80 * 160 + i] = 0;
  const sim = trial({ mapBounds: {
    width: 5300, height: 5300, spawnX: 1000, spawnY: 1500, walkGrid: grid, walkCells: grid,
    isWalkable: (x, y) => isWalkableCell(grid, x, y),
  } });
  const centers = new Set<string>();
  for (let index = 0; index < 4; index++) {
    const state = !index ? sim.getState() : sim.enterRoom(index === 3 ? 'boss' : 'fight', index, 1);
    const { centerX, centerY, radius } = state.roomCombat!;
    centers.add([centerX, centerY].join(','));
    expect(state.player).toMatchObject({ x: centerX, y: centerY, vx: 0, vy: 0, moving: false });
    expect(state.monsters.every(m => isWalkableCell(grid, m.x, m.y))).toBe(true);
    for (let dx = -radius; dx <= radius; dx += 16) {
      for (let dy = -radius; dy <= radius; dy += 16) {
        if (!isWalkableCell(grid, centerX + dx, centerY + dy)) throw new Error('戰鬥範圍含牆面');
      }
    }
    sim.step(50, { moveX: 0, moveY: 1 });
    defeatWaves(sim);
  }
  expect(centers.size).toBe(4);
});

it('沒有完整空地時保留可行走的出生點', () => {
  const mask = new Uint8Array(8 * 8).fill(1);
  const grid = { width: 8, height: 8, cellSize: 32, mask };
  const sim = trial({ mapBounds: {
    width: 256, height: 256, spawnX: 89, spawnY: 171, walkGrid: grid,
    isWalkable: (x, y) => isWalkableCell(grid, x, y),
  } });
  expect(sim.roomCombat?.view).toMatchObject({ centerX: 89, centerY: 171 });
});

it('清房時收取遠處的卡片與金幣，換房後不重複收取', () => {
  const sim = trial();
  const drop = { x: 20, y: 20, magnetizing: false, vacuum: false, dead: false };
  sim.pickups.push({ ...drop, id: sim.nextEntityId++, kind: 'card', itemId: 4001, value: 1 },
    { ...drop, id: sim.nextEntityId++, kind: 'zeny', value: 888 });
  defeatWaves(sim);
  expect(sim.pickups).toHaveLength(0);
  expect(sim.zeny).toBeGreaterThanOrEqual(888);
  expect(sim.drainEvents()).toContainEqual(expect.objectContaining({ type: 'drop_reveal', itemId: 4001 }));
  const collected = sim.zeny;
  const cards = [...sim.lootCards];
  expect(cards).toContain(4001);
  sim.enterRoom('fight', 1, 1);
  sim.step(50, idle);
  expect(sim.zeny).toBe(collected);
  expect(sim.lootCards).toEqual(cards);
});

it.each(['prontera', 'payon_cave'])('普通難度一級劍士可用技能與走位通過三房和頭目 %s', stageId => {
  const sim = trial({ stageId }, 'swordsman', true);
  for (let i = 0; i <= 3; i++) {
    if (i > 0) sim.enterRoom(i === 3 ? 'boss' : 'fight', i, 1);
    const skills = ['bash', 'magnum'].slice(0, stageId === 'payon_cave' ? 2 : i);
    sim.setRoomTracks(skills.map(id => ({
      id, level: stageId === 'payon_cave' ? 3 : i === 3 && id === 'bash' ? 2 : 1,
      extraCount: 0, extraTargets: 0, extraBurst: 0, burst: 1, area: 0, cooldownFactor: 1,
    })));
    const start = sim.elapsedMs;
    respondToWarnings(sim);
    expect(sim.elapsedMs - start).toBeLessThan(i === 3 ? 36_000 : 23_000);
    expect(sim.elapsedMs - start).toBeGreaterThan(i === 3 ? 17_000 : 11_000);
    expect(sim.roomCombat?.view.cleared).toBe(true);
  }
  expect(sim.finishRooms().summary?.victory).toBe(true);
});
