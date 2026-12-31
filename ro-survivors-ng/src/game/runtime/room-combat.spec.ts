import { expect, it } from 'vitest';
import { isWalkableCell, pathTo } from '@engine';
import { deathPickups, pickupEventSource } from '../events/loot-presentation';
import { buildRoomLayout, roomBounds } from './room-layout';
import { computeBattleClickPath, resolveBattleMoveInput } from './battle-click-move';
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
  const moving = sim.step(50, { moveX: 1, moveY: 0 });
  expect(moving.wave.elapsedMs).toBe(cleared.wave.elapsedMs + 50);
  expect(moving.player.x).toBeGreaterThan(cleared.player.x);
  expect(moving.player.hp).toBe(cleared.player.hp);
  expect(moving.phase).toBe('running');
  sim.setPaused(true);
  expect(sim.step(50, { moveX: 1, moveY: 0 }).player.x).toBe(moving.player.x);
  expect(sim.getState().wave.elapsedMs).toBe(moving.wave.elapsedMs);
  sim.setPaused(false);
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
  const { centerX } = sim.enterRoom('boss', 3, 1).roomCombat!;
  const hp = sim.hp;
  for (let i = 0; i < 40; i++) sim.stepIntermediate(50, idle);
  const warning = sim.getState().roomCombat!.warning!;
  expect(warning.x).toBe(centerX);
  expect(sim.getState().monsters[0]?.bossElevation).toBeGreaterThan(0);
  expect(sim.useRoomItem('freeze')).toBe(true);
  expect(sim.useRoomItem('freeze')).toBe(false);
  expect(sim.useRoomItem('speed')).toBe(true);
  for (let i = 0; i < 60; i++) sim.stepIntermediate(50, { moveX: 1, moveY: 0 });
  expect(sim.playerX).toBeGreaterThan(centerX + 400);
  expect(sim.mapBounds.isWalkable!(sim.playerX, sim.playerY)).toBe(true);
  expect(sim.mapBounds.isWalkable!(sim.playerX + 16, sim.playerY)).toBe(false);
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
    const walkable = sim.mapBounds.isWalkable!;
    if (!walkable(sim.playerX, sim.playerY) || sim.monsters.some(m => !walkable(m.x, m.y)) ||
      (room.warning && !walkable(room.warning.x, room.warning.y))) throw new Error('角色、怪物或警示穿牆');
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

it.each(['field', 'cave'] as const)('逐格核對 %s 所有房型的走道、柱體、牆壁及門前通路', theme => {
  const shapes = new Set<string>();
  for (let i = 0; i < 9; i++) {
    const kind = i === 8 ? 'boss' : i === 7 ? 'pursuit' : 'fight';
    const layout = buildRoomLayout(theme, kind, i, 1);
    const { rows, tileSize } = layout;
    const { spawnX, spawnY, walkGrid } = roomBounds(layout);
    const grid = walkGrid!;
    const width = rows[0]!.length;
    expect(width).toBeGreaterThanOrEqual(13);
    const wide = i === (theme === 'field' ? 1 : 4);
    const long = i === (theme === 'field' ? 4 : 2);
    if (wide) {
      expect(width).toBe(21);
      expect(rows[(rows.length - 1) / 2]!).toMatch(/^#[.P]{19}#$/);
    } else expect(width).toBeLessThanOrEqual(17);
    if (long) expect(rows.length).toBe(33);
    else expect([19, 21, 25, 27]).toContain(rows.length);
    expect(rows.at(-1)!.match(/E/g)).toHaveLength(1);
    expect(isWalkableCell(grid, spawnX, spawnY)).toBe(true);
    shapes.add(rows.join(''));
    for (const [y, row] of rows.entries()) {
      expect(row.length).toBe(width);
      for (const [x, tile] of [...row].entries()) {
        const px = spawnX + (x - (width - 1) / 2) * tileSize;
        const py = spawnY + (y - (rows.length - 1) / 2) * tileSize;
        const open = tile === '.' || tile === 'P';
        if (isWalkableCell(grid, px, py) !== open) throw new Error(`碰撞與地板不符：${i} / ${x},${y}`);
        if (open && !pathTo(grid, spawnX, spawnY, px, py)) throw new Error(`無法到達地板：${i} / ${x},${y}`);
      }
    }
    for (const count of [1, 2, 3, 4]) {
      const actual = buildRoomLayout(theme, kind, i, count);
      const wall = actual.rows[0]!;
      const gateGrid = roomBounds(actual).walkGrid!;
      const gates = [...wall.matchAll(/D/g)].map(match => match.index);
      expect(gates).toHaveLength(count);
      for (const x of gates) {
        expect(wall.slice(x - 1, x + 2)).toBe('#D#');
        expect(wall[width - 1 - x]).toBe('D');
        const px = spawnX + (x - (width - 1) / 2) * tileSize;
        const py = spawnY - (rows.length - 1) * tileSize / 2;
        expect(actual.rows[1]![x]).toBe('P');
        expect(pathTo(gateGrid, spawnX, spawnY, px, py + tileSize)).not.toBeNull();
        for (const dx of [-12, 12]) for (const dy of [-12, 12]) {
          expect(isWalkableCell(gateGrid, px + dx, py + tileSize + dy)).toBe(true);
        }
      }
    }
  }
  expect(shapes.size).toBe(9);
});

it('換房重建遮罩及追擊流場，重設速度，所有房間都不受舊地圖限制', () => {
  const sim = trial({ mapBounds: {
    width: 256, height: 256, spawnX: 89, spawnY: 171, isWalkable: () => false,
  } });
  for (let index = 0; index < 8; index++) {
    const previous = sim.monsterNavigation;
    const doors = 1 + index % 4;
    const state = index ? sim.enterRoom(index === 7 ? 'boss' : 'fight', index, 1, doors) : sim.getState();
    const { layout } = state.roomCombat!;
    expect(layout.rows[0]!.match(/D/g)).toHaveLength(index === 0 ? 3 : index === 7 ? 1 : doors);
    if (index) expect(sim.monsterNavigation).not.toBe(previous);
    expect(state.player).toMatchObject({ x: 2048, y: 2048, vx: 0, vy: 0, moving: false });
    expect(state.monsters.every(m => state.mapBounds.isWalkable!(m.x, m.y))).toBe(true);
    sim.step(50, { moveX: 0, moveY: 1 });
    defeatWaves(sim);
  }
});

it('天井阻擋玩家、鎖定及飛箭，敵人可繞過天井接近玩家', () => {
  const sim = trial();
  defeatWaves(sim);
  sim.enterRoom('fight', 1, 1);
  const { centerX, centerY } = sim.roomCombat!.view;
  const enemy = sim.monsters[0]!;
  enemy.x = centerX;
  enemy.y = centerY - 6 * 64;
  enemy.hp = enemy.maxHp = 100_000;
  const grid = sim.mapBounds.walkGrid!;
  expect(pathTo(grid, centerX, centerY, enemy.x, enemy.y)!.length).toBeGreaterThan(1);
  expect(sim.findSkillCandidates(600).some(s => s.monster.id === enemy.id)).toBe(false);
  sim.resolvePlayerPosition(enemy.x, enemy.y, false);
  expect(sim.playerY).toBeGreaterThan(centerY - 3 * 64);
  sim.projectiles.push({
    id: sim.nextEntityId++, owner: 'player', skillId: 'atk_bow', isBasic: true, fx: '',
    ttlMs: 5000, maxTtlMs: 5000, x: centerX, y: centerY, vx: 0, vy: -10_000, rawDamage: 900,
    element: 'neutral', radius: 4, pierceLeft: 1, hitIds: new Set(),
  });
  sim.updateProjectiles(0.05, 50, sim.nextEntityId);
  expect(sim.projectiles).toHaveLength(0);
  expect(enemy.hp).toBe(enemy.maxHp);
  for (let i = 0; i < 300; i++) {
    sim.stepIntermediate(50, idle);
    if (!isWalkableCell(grid, enemy.x, enemy.y)) throw new Error('敵人穿牆');
    if (Math.hypot(enemy.x - sim.playerX, enemy.y - sim.playerY) < 60) break;
  }
  expect(Math.hypot(enemy.x - sim.playerX, enemy.y - sim.playerY)).toBeLessThan(60);
});

it('擊殺當下只發放一次角色經驗與金幣，留下可拾取的局內經驗寶石', () => {
  const sim = trial();
  sim.rng = () => 0.149;
  sim.charTrackBaseLevel = 99;
  const enemy = sim.monsters[0]!;
  expect(sim.getState().roomCombat?.baseExpGained).toBe(0);
  sim.drainEvents();
  sim.killMonster(enemy);
  sim.killMonster(enemy);
  const state = sim.getState();
  expect(state.roomCombat?.baseExpGained).toBe(enemy.exp);
  expect(state.player.exp).toBe(0);
  expect(state.loot.zeny).toBe(2);
  expect(state.pickups.some(p => p.kind === 'zeny')).toBe(false);
  expect(state.pickups.some(p => p.kind === 'gem')).toBe(true);
  const events = sim.drainEvents();
  const death = events.find(e => e.type === 'monster_die')!;
  const coins = events.filter(e => e.type === 'pickup' && e.kind === 'zeny');
  expect(coins).toHaveLength(1);
  expect(deathPickups.get(death)?.find(p => p.kind === 'zeny')?.id).toBe(pickupEventSource.get(coins[0]!));
  sim.rng = () => 0.99;
  defeatWaves(sim);
  expect(sim.zeny).toBe(2);
  expect(sim.getState().roomCombat?.baseExpGained).toBe(6);
  expect(sim.level).toBeGreaterThan(1);
  const next = sim.enterRoom('pursuit', 1, 2);
  expect(next.loot.zeny).toBe(2);
  const elite = sim.monsters.find(m => m.elite)!;
  sim.killMonster(elite);
  expect(sim.getState().roomCombat?.baseExpGained).toBe(6 + elite.exp);
  expect(sim.zeny).toBe(2 + 15 + elite.exp * 3);
});

it('一般模式仍按關卡倍率發放角色與職業經驗，金幣在地上等待拾取', () => {
  const sim = trial({ stageId: 'payon_cave' });
  const enemy = sim.monsters[0]!;
  sim.init({ ...sim.config, roomTrial: undefined });
  sim.rng = () => 0.17;
  sim.killMonster(enemy);
  expect(sim.charBaseExpGained).toBeCloseTo(enemy.exp * 0.02);
  expect(sim.charJobExpGained).toBeGreaterThan(0);
  expect(sim.zeny).toBe(0);
  expect(sim.pickups.some(p => p.kind === 'zeny')).toBe(true);
});

it('死亡前已入帳的洞穴擊殺經驗與金幣完整交給本區結算，不先折半', () => {
  const sim = trial({ stageId: 'payon_cave' });
  sim.rng = () => 0.1;
  const [first, other] = sim.monsters;
  sim.killMonster(first);
  const state = sim.getState();
  expect(state.roomCombat?.baseExpGained).toBe(first.exp);
  expect(state.loot.zeny).toBe(1 + Math.ceil(first.exp / 2));
  sim.hurtPlayer(1_000, other, true);
  waitForClear(sim, 2);
  expect(sim.getState().summary).toMatchObject({
    victory: false, baseExpGained: first.exp, zenyEarned: state.loot.zeny, jobExpGained: 0,
  });
});

it.each([
  { stageId: 'prontera', base: 69 + 700, bossCoins: 420 },
  { stageId: 'payon_cave', base: 23 * (15 + 15 + 18) + 1400, bossCoins: 840 },
])('普通七房與王房以怪物原值結算 $stageId，不套用角色等差或關卡倍率', ({ stageId, base, bossCoins }) => {
  const sim = trial({ stageId });
  // 避開普通怪金幣擲骰，確認七房沒有固定金幣，只有頭目保證掉落。
  sim.rng = () => 0.99;
  for (let index = 0; index <= 7; index++) {
    if (index) sim.enterRoom(index === 7 ? 'boss' : 'fight', index, 1);
    defeatWaves(sim);
    if (index < 7) expect(sim.zeny).toBe(0);
  }
  expect(sim.getState().roomCombat?.baseExpGained).toBe(base);
  // 新手角色也有初始幸運值，頭目金幣仍受這筆原有加成影響。
  const coins = Math.round(bossCoins * (sim.stats.zenyMult + sim.stats.luckGoldBonus));
  expect(sim.finishRooms().summary).toMatchObject({
    kills: 70, baseExpGained: base, jobExpGained: 0, zenyEarned: coins,
  });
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

it.each(['prontera', 'payon_cave'])('普通難度一級劍士可用技能與走位通過七房和頭目 %s', stageId => {
  const sim = trial({ stageId }, 'swordsman', true);
  for (let i = 0; i <= 7; i++) {
    if (i > 0) sim.enterRoom(i === 7 ? 'boss' : 'fight', i, 1);
    const skills = ['bash', 'magnum'].slice(0, stageId === 'payon_cave' ? 2 : i);
    sim.setRoomTracks(skills.map(id => ({
      id, level: stageId === 'payon_cave' ? 3 : i === 7 && id === 'bash' ? 2 : 1,
      extraCount: 0, extraTargets: 0, extraBurst: 0, burst: 1, area: 0, cooldownFactor: 1,
    })));
    const start = sim.elapsedMs;
    respondToWarnings(sim);
    expect(sim.elapsedMs - start).toBeLessThan(i === 7 ? 36_000 : 23_000);
    expect(sim.elapsedMs - start).toBeGreaterThan(i === 7 ? 17_000 : 11_000);
    expect(sim.roomCombat?.view.cleared).toBe(true);
  }
  expect(sim.finishRooms().summary?.victory).toBe(true);
});

/** 沿用戰場點地尋路與 60 Hz 步長，從當前位置走到指定格中央。 */
function walkToRoomTile(sim: DefaultBattleSimulator, column: number, row: number): void {
  const { centerX, centerY, layout } = sim.roomCombat!.view;
  const { tileSize, rows } = layout;
  const target = {
    x: centerX + (column - (rows[0]!.length - 1) / 2) * tileSize,
    y: centerY + (row - (rows.length - 1) / 2) * tileSize,
  };
  const { walkGrid, width, height } = sim.mapBounds;
  let player = { x: sim.playerX, y: sim.playerY };
  let clickPath = computeBattleClickPath(walkGrid!, { x0: 0, y0: 0, x1: width, y1: height }, player, target);
  expect(clickPath).not.toBeNull();
  for (let tick = 0; tick < 1200 && clickPath; tick++) {
    const resolved = resolveBattleMoveInput({ inputX: 0, inputY: 0, yaw: 0, player, clickPath });
    clickPath = resolved.clickPath;
    const waypoint = clickPath?.[0];
    player = sim.stepIntermediate(1000 / 60, {
      moveX: resolved.moveX, moveY: resolved.moveY,
      waypointDistance: waypoint ? Math.hypot(waypoint.x - player.x, waypoint.y - player.y) : 0,
    });
    if (!isWalkableCell(walkGrid!, player.x, player.y)) throw new Error('清房後穿越牆壁');
  }
  expect(Math.hypot(target.x - player.x, target.y - player.y)).toBeLessThan(6);
}

it.each(['prontera', 'payon_cave'])('清房後可依點地路徑走到 %s 各門前，移動不重複收獎', stageId => {
  const sim = trial({ stageId });
  for (let i = 0; i < 9; i++) {
    if (i) sim.enterRoom(i === 8 ? 'boss' : i === 7 ? 'pursuit' : 'fight', i, 1, i % 4 + 1);
    defeatWaves(sim);
    const room = sim.roomCombat!.view;
    const loot = sim.getState().loot;
    const before = sim.elapsedMs;
    sim.drainEvents();
    const { rows } = room.layout;
    const middle = (rows[0]!.length - 1) / 2;
    // 寬房左右最外側都必須可達。一般房的寶箱固定在北牆下第二列，領取後才走向門檻。
    if (rows[0]!.length === 21) {
      walkToRoomTile(sim, 1, (rows.length - 1) / 2);
      walkToRoomTile(sim, rows[0]!.length - 2, (rows.length - 1) / 2);
    }
    if (room.kind === 'fight') walkToRoomTile(sim, middle, 2);
    for (const match of rows[0]!.matchAll(/D/g)) walkToRoomTile(sim, match.index, 1);
    expect(sim.elapsedMs).toBeGreaterThan(before);
    expect(sim.getState().loot).toEqual(loot);
    expect(sim.drainEvents().some(e => e.type === 'pickup' || e.type === 'monster_spawn')).toBe(false);
    expect(sim.getState().phase).toBe('running');
    expect(sim.getState().roomCombat?.cleared).toBe(true);
  }
});

it('末隻魔物死亡當步即可擋下致命殘箭，長時間等待只推進時間與冷卻', () => {
  const sim = trial({ phasedSkills: true });
  defeatWaves(sim);
  sim.enterRoom('boss', 7, 1);
  sim.setRoomTracks([{ id: 'bash', level: 1, extraCount: 0, extraTargets: 0,
    extraBurst: 0, burst: 1, area: 0, cooldownFactor: 1 }]);
  sim.killMonster(sim.monsters[0]!);
  sim.projectiles.push({
    id: sim.nextEntityId++, owner: 'monster', skillId: 'mob_poring', isBasic: false, fx: '',
    ttlMs: 5000, maxTtlMs: 5000, x: sim.playerX, y: sim.playerY, vx: 0, vy: 0, rawDamage: 1_000_000,
    element: 'neutral', radius: 14, pierceLeft: 0, hitIds: new Set(),
  });
  sim.scheduled.push({ delayMs: 200, fn: () => sim.hurtPlayer(1_000_000, undefined, true) });
  const state = sim.step(50, idle);
  expect(state.roomCombat?.cleared).toBe(true);
  const casts = sim.skills.map(slot => slot.casts);
  for (let i = 0; i < 1200; i++) sim.stepIntermediate(50, idle);
  expect(sim.getState().wave.elapsedMs).toBe(state.wave.elapsedMs + 60_000);
  expect(sim.dead).toBe(false);
  expect(sim.monsters).toHaveLength(0);
  expect(sim.projectiles).toHaveLength(0);
  expect(sim.scheduled).toHaveLength(0);
  expect(sim.skills.map(slot => slot.casts)).toEqual(casts);
  expect(sim.skills.every(slot => slot.cooldownMs === 0)).toBe(true);
  expect(sim.finishRooms().summary?.victory).toBe(true);
});

it.each([1, 3])('商店提供 %i 扇北門，互動點可由南側出生點直接步行抵達', count => {
  const sim = trial();
  expect(sim.enterRoom('fight', 1, 1, count, { shop: true }).roomCombat?.shop).toBeUndefined();
  defeatWaves(sim);
  const state = sim.enterRoom('fight', 1, 1, count, { shop: true });
  const { layout, shop, centerX, centerY } = state.roomCombat!;
  expect(layout.rows).toHaveLength(11);
  expect(layout.rows.every(row => row.length === 13)).toBe(true);
  expect(layout.rows[0]!.split('D').length - 1).toBe(count);
  expect(layout.rows[10]![6]).toBe('E');
  expect(state.player).toMatchObject({ x: centerX, y: centerY + 2.6 * layout.tileSize });
  expect(state.monsters).toEqual([]);
  expect(shop).toMatchObject({
    merchant: { x: centerX - 3.8 * 64, y: centerY },
    smith: { x: centerX + 3.8 * 64, y: centerY + 1.5 * 64 },
    dummy: { x: centerX + 4 * 64, y: centerY - 1.75 * 64 },
    active: false, damage: 0, elapsedMs: 0, dps: 0,
  });
  const grid = state.mapBounds.walkGrid!;
  const exits = [...layout.rows[0]!].flatMap((tile, x) => tile === 'D'
    ? [{ x: centerX + (x - 6) * 64, y: centerY - 4 * 64 }] : []);
  for (const point of [shop!.merchant, shop!.smith, shop!.dummy, ...exits]) {
    expect(isWalkableCell(grid, point.x, point.y)).toBe(true);
    expect(pathTo(grid, state.player.x, state.player.y, point.x, point.y)).not.toBeNull();
  }
  const moved = sim.step(50, { moveX: 1, moveY: 0 });
  expect(moved.player.x).toBeGreaterThan(centerX);
  expect(moved.roomCombat!.shop!.elapsedMs).toBe(0);
  const next = sim.enterRoom(count === 1 ? 'boss' : 'fight', 2, 1);
  expect(next.roomCombat?.shop).toBeUndefined();
  expect(next.monsters.length).toBeGreaterThan(0);
  expect(sim.resetRoomDummy().roomCombat?.shop).toBeUndefined();
});

it.each(['swordsman', 'mage', 'archer', 'acolyte', 'thief', 'merchant', 'taekwon', 'ninja', 'gunslinger'] as const)(
  '%s 只在練習範圍內自動出手，暫停、離開及重設不改正式戰績、生命或技能冷卻', job => {
    const sim = trial({}, job, true);
    defeatWaves(sim);
    sim.hp = 7;
    sim.skills[0]!.cooldownMs = 724;
    const initial = sim.enterRoom('fight', 1, 1, 3, { shop: true });
    sim.drainEvents();
    const { dummy, radius } = initial.roomCombat!.shop!;
    const stats = { kills: sim.kills, charBaseExpGained: sim.charBaseExpGained, elapsedMs: sim.elapsedMs, combo: { ...sim.combo } };
    sim.playerX = dummy.x - radius - 1;
    sim.playerY = dummy.y;
    for (let i = 0; i < 30; i++) sim.stepIntermediate(50, idle);
    expect(sim.drainEvents()).toEqual([]);
    expect(sim.getState().roomCombat!.shop!.damage).toBe(0);
    sim.playerX = dummy.x - 32;
    for (let i = 0; i < 80; i++) sim.stepIntermediate(50, idle);
    const shop = sim.getState().roomCombat!.shop!;
    const hits = sim.drainEvents();
    expect(shop.active).toBe(true);
    expect(shop.damage).toBeGreaterThan(0);
    expect(shop.elapsedMs).toBe(4000);
    expect(shop.dps).toBe(Math.round(shop.damage / 4));
    expect(hits.some(event => event.type === 'skill_cast')).toBe(true);
    expect(hits.some(event => event.type === 'damage' && !event.isPlayerTarget &&
      event.x === dummy.x && event.y === dummy.y)).toBe(true);
    expect(hits.some(event => event.type === 'monster_die' || event.type === 'char_exp')).toBe(false);
    expect(initial.roomCombat!.shop!.damage).toBe(0);
    sim.setPaused(true);
    expect(sim.step(50, idle).roomCombat!.shop).toEqual(shop);
    sim.setPaused(false);
    sim.playerX = dummy.x - radius - 8;
    for (let i = 0; i < 30; i++) sim.stepIntermediate(50, idle);
    expect(sim.getState().roomCombat!.shop).toEqual({ ...shop, active: false });
    sim.playerX = dummy.x - 32;
    sim.stepIntermediate(50, idle);
    expect(sim.resetRoomDummy().roomCombat!.shop).toMatchObject({ damage: 0, elapsedMs: 0, dps: 0 });
    expect(sim.useRoomItem('heal')).toBe(false);
    const next = sim.enterRoom('fight', 2, 1);
    expect(next.player.hp).toBe(7);
    expect(next.player.skills).toEqual(initial.player.skills);
    expect(next.loot).toEqual(initial.loot);
    expect(next.damageLog).toEqual(initial.damageLog);
    expect(next.pickups).toHaveLength(0);
    expect(next.zones).toHaveLength(0);
    expect(next.projectiles).toHaveLength(0);
    expect(sim).toMatchObject(stats);
  },
);

it('靶區切換技能軌道後用原施放器發射冰箭，重設會捨棄尚未到達的投射物', () => {
  const sim = trial({}, 'mage', true);
  defeatWaves(sim);
  const { dummy } = sim.enterRoom('fight', 1, 1, 3, { shop: true }).roomCombat!.shop!;
  sim.playerX = dummy.x - 72;
  sim.playerY = dummy.y;
  sim.stepIntermediate(50, idle);
  sim.drainEvents();
  sim.setRoomTracks([{ id: 'coldbolt', level: 3, extraCount: 0, extraTargets: 0,
    extraBurst: 0, burst: 1, area: 0, cooldownFactor: 1 }]);
  let projectile = false;
  for (let i = 0; i < 100; i++) {
    const state = sim.step(50, idle);
    if (state.projectiles.some(shot => shot.skillId === 'atk_rod')) projectile = true;
  }
  const events = sim.drainEvents();
  expect(projectile).toBe(true);
  expect(events.some(event => event.type === 'damage' && event.skillId === 'coldbolt')).toBe(true);
  expect(sim.resetRoomDummy().projectiles).toEqual([]);
  expect(sim.skills.find(slot => slot.id === 'coldbolt')!.casts).toBe(0);
});
