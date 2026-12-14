// @ts-expect-error 核心規格型別未載入 Node.js。
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';

import { normalizeAccountStash } from '../inventory/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { decodeRunSnapshot, encodeRunSnapshot } from '../saves/run-session/snapshot-codec';
import type { BattleEvent } from '../events/battle-event';
import type { BattleInitConfig } from '../runtime/battle-init';
import { createRuntimeMonster, type RuntimeMonster } from '../spawning/wave-spawner';
import { DefaultBattleSimulator } from '../runtime/battle-simulator';
import { skillAtomSnapshotSchema } from '../skills/skill-atom-snapshot';
import { bossTreeSnapshotSchema } from './boss-tree-snapshot';
import { BossAttackController } from './controller';
import type { Point } from './cast';

const bosses = [
  { id: 'orc_hero', stageId: 'orc_village', minion: 'orc_warrior', count: 4, summon: 'summonOrcWarriors' },
  { id: 'baphomet', stageId: 'maze', minion: 'baphomet_jr', count: 3, summon: 'summonBaphometJuniors' },
] as const;

/** 本批會新增招式的兩隻首領。 */
type BossId = (typeof bosses)[number]['id'];

const bounds = { width: 3500, height: 3500, spawnX: 1600, spawnY: 1600 };
const aim = { x: 1680, y: 1600 };
const prefix = 'battle.bossAttack.';
const idle = { moveX: 0, moveY: 0 };

/** 限定下一次可選招式。以正式快照欄位設定冷卻，執行時仍由控制器選招。 */
function armOnly(controller: BossAttackController, boss: RuntimeMonster, slot: number, now: number): void {
  const saved = bossTreeSnapshotSchema.parse(JSON.parse(JSON.stringify(controller.captureTree(boss))));
  expect(slot).toBeLessThan(saved.readyAt.length);
  saved.readyAt = saved.readyAt.map((_, index) => index === slot ? now : 100_000);
  controller.restoreTree(boss, saved, now);
}

/** 以指定時間及目標推進控制器，便於觀察一次招式的完整工作。 */
function arena(id: BossId, options: { huntVersion?: 1 | 2; tier3?: boolean; allowSummons?: boolean } = {}) {
  const boss = createRuntimeMonster({ defId: id, id: 1, x: 1600, y: 1600, elapsedSec: 0,
    difficulty: DEFAULT_DIFFICULTY, stageTier: 3, gemExpMult: 1, elite: false })!;
  const controller = new BossAttackController();
  controller.reset(416);
  const spawns: { id: string; x: number; y: number }[] = [];
  const hits: { at: number; amount: number; trueDamage: boolean; key?: string }[] = [];
  const events: BattleEvent[] = [];
  let player = aim;
  let now = 0;
  const host = {
    bounds, huntVersion: options.huntVersion, get nowMs() { return now; },
    gcdMultiplier: 1, cadence: options.tier3 ? 1.2 : 1, allowSummons: options.allowSummons ?? true, endless: false,
    geffen: { tier3: options.tier3 ?? false, maxPlayerHp: 10_000, enemies: [boss], spawnMinion: () => undefined,
      despawnMinion: () => undefined, forcePlayer: () => undefined, slowPlayer: () => undefined },
    target: () => player,
    hurt: (amount: number, trueDamage = false, _source?: RuntimeMonster, key?: string) => {
      hits.push({ at: now, amount, trueDamage, key });
    },
    emit: (event: BattleEvent) => events.push(event),
    spawn: (minion: string, x: number, y: number) => { spawns.push({ id: minion, x, y }); return true; },
    spawnBellGuardian: () => undefined,
  };
  controller.update(boss, host);
  return {
    boss, controller, hits, events, spawns,
    /** 時間推進後讀取首領外觀與仍在場的預警。 */
    step(at: number, target: Point = aim) {
      now = at;
      player = target;
      controller.update(boss, host);
      return controller.view(boss, at);
    },
  };
}

it('地震斬第一圈鎖定當前目標，後續七圈每 180 ms 重新瞄準', () => {
  const trial = arena('orc_hero');
  armOnly(trial.controller, trial.boss, 4, 0);
  const first = trial.step(3000)?.bossTelegraphs?.[0]!;
  expect(first).toMatchObject({ kind: 'circle', ...aim, radius: 72, remainingMs: 1100 });
  for (let i = 1; i <= 6; i++) {
    const target = { x: aim.x + i * 24, y: aim.y + 40 };
    const warning = trial.step(3000 + i * 180, target)?.bossTelegraphs?.at(-1)!;
    expect(warning).toMatchObject({ kind: 'circle', radius: 72, remainingMs: 1100 });
    expect(Math.hypot(warning.x - target.x, warning.y - target.y)).toBeLessThanOrEqual(220);
  }
  trial.step(4099);
  expect(trial.hits).toEqual([]);
  trial.step(4100);
  expect(trial.hits).toEqual([{ at: 4100, amount: trial.boss.damage * 2, trueDamage: false, key: prefix + 'seismicSlash' }]);
  const last = trial.step(4260)?.bossTelegraphs?.at(-1);
  expect(last).toMatchObject({ kind: 'circle', radius: 72, remainingMs: 1100 });
  expect(last?.id).toBe(first.id + 7);
});

it('傳送於 320 ms 後取新目標，淡入後在落點結算 1100 ms 預警', () => {
  const trial = arena('baphomet');
  armOnly(trial.controller, trial.boss, 4, 0);
  expect(trial.step(3000)?.bossTelegraphs).toEqual([]);
  expect(trial.step(3160)?.bossOpacity).toBeCloseTo(0.5);
  const newAim = { x: 1765, y: 1510 };
  const arrival = trial.step(3320, newAim);
  const warning = arrival?.bossTelegraphs?.[0]!;
  expect(arrival?.bossOpacity).toBe(0);
  expect(warning).toMatchObject({ kind: 'circle', x: trial.boss.x, y: trial.boss.y, radius: 150, remainingMs: 1100 });
  const distance = Math.hypot(warning.x - newAim.x, warning.y - newAim.y);
  expect(distance).toBeGreaterThanOrEqual(55);
  expect(distance).toBeLessThanOrEqual(85);
  expect(trial.step(3395, newAim)?.bossOpacity).toBeCloseTo(0.5);
  trial.step(4419, newAim);
  expect(trial.hits).toEqual([]);
  trial.step(4420, newAim);
  expect(trial.hits).toEqual([{ at: 4420, amount: trial.boss.damage * 2.4, trueDamage: false, key: prefix + 'teletransporte' }]);
});

it.each(bosses)('$id 即時召喚並在 18 秒後允許再次召喚', ({ id, minion, count, summon }) => {
  const trial = arena(id);
  armOnly(trial.controller, trial.boss, 5, 0);
  trial.step(3000);
  expect(trial.events).toContainEqual({ type: 'boss_cast', monsterId: trial.boss.id, nameKey: prefix + summon });
  expect(trial.spawns.map((spawn) => spawn.id)).toEqual(Array(count).fill(minion));
  for (const spawn of trial.spawns) expect(Math.hypot(spawn.x - trial.boss.x, spawn.y - trial.boss.y)).toBeCloseTo(110);
  trial.step(20_999);
  expect(trial.spawns).toHaveLength(count);
  trial.step(21_000);
  expect(trial.spawns).toHaveLength(count * 2);

  const forbidden = arena(id, { allowSummons: false });
  for (let ms = 3000; ms < 46000; ms += 250) forbidden.step(ms);
  expect(forbidden.spawns).toEqual([]);
  expect(forbidden.events.some((event) => event.type === 'boss_cast' && event.nameKey === prefix + summon)).toBe(false);
});

it('獸人狂怒的兩翼留出 26 度安全缺口，命中造成 30% 最大生命的真實傷害', () => {
  const trial = arena('orc_hero', { tier3: true });
  armOnly(trial.controller, trial.boss, 6, 0);
  const cones = trial.step(3000)?.bossTelegraphs?.filter((area) => area.kind === 'cone') ?? [];
  expect(cones).toHaveLength(2);
  const [left, right] = cones;
  expect(left).toMatchObject({ radius: 720, tint: 'tier3', remainingMs: 1500 });
  expect(right).toMatchObject({ radius: 720, tint: 'tier3', remainingMs: 1500 });
  expect(right!.angle - right!.halfAngle - left!.angle - left!.halfAngle).toBeCloseTo(26 * Math.PI / 180);
  const hit = { x: left!.x + 100 * Math.cos(left!.angle), y: left!.y + 100 * Math.sin(left!.angle) };
  trial.step(4499, hit);
  expect(trial.hits).toEqual([]);
  trial.step(4500, hit);
  expect(trial.hits).toEqual([{ at: 4500, amount: 3000, trueDamage: true, key: prefix + 'orcFury' }]);
});

it('深淵落雷由五圈四線組成，所有命中共用同一首領的三秒保護', () => {
  const trial = arena('baphomet', { tier3: true });
  armOnly(trial.controller, trial.boss, 6, 0);
  const first = trial.step(3000)?.bossTelegraphs?.[0]!;
  expect(first).toMatchObject({ kind: 'circle', ...aim, radius: 95, tint: 'tier3', remainingMs: 1200 });
  const second = trial.step(3350)?.bossTelegraphs?.find((warning) => warning.id === first.id + 1)!;
  expect(Math.hypot(second.x - first.x, second.y - first.y)).toBeCloseTo(260);
  const snapshot = trial.controller.captureTree(trial.boss)!;
  expect(snapshot.queue.filter((task) => task.type === 'warn').map((task) => [
    task.at, task.area.kind, task.trueDamage,
  ])).toEqual([[3700, 'circle', 0.3], [3700, 'line', 0.3], [4050, 'circle', 0.3],
    [4050, 'line', 0.3], [4400, 'circle', 0.3], [4400, 'line', 0.3]]);
  trial.step(4200, first);
  trial.step(4550, second);
  expect(trial.hits).toEqual([{ at: 4200, amount: 3000, trueDamage: true, key: prefix + 'abyssLightning' }]);
});

it.each(bosses)('$id 依詞條配置冷卻', ({ id }) => {
  const latest = arena(id, { tier3: true });
  const normal = arena(id);
  expect(latest.controller.captureTree(latest.boss)?.readyAt).toHaveLength(7);
  expect(normal.controller.captureTree(normal.boss)?.readyAt).toHaveLength(6);
});

/** 初始化正式場次。劇情測試模式停用自然生成，讓驗收只觀察指定首領。 */
function prepareRun(spec: (typeof bosses)[number]) {
  const character = createCharacter({ name: '首領驗收', job: 'mage', slot: 0,
    look: DEFAULT_CHARACTER_LOOK, stats: initialStats() }, { id: 'wave-406', createdAt: 1, characters: [] });
  const config: BattleInitConfig = { character, stash: normalizeAccountStash(), stageId: spec.stageId,
    expandedContent: true, difficulty: DEFAULT_DIFFICULTY, mapBounds: bounds, isStory: true, seed: 406 };
  const sim = new DefaultBattleSimulator();
  sim.init(config);
  const id = sim.spawnTestMonster({ defId: spec.id, tier: 'mvp', x: 1690, y: 1600, hp: 100_000 })!;
  sim.step(25, idle);
  sim.drainEvents();
  return { sim, config, boss: sim.monstersById.get(id)! };
}

/** 以遊戲匯出格式存讀，逐步比對事件與首領、召喚物的狀態。 */
function validateRoundTrip(sim: DefaultBattleSimulator, config: BattleInitConfig, steps: number): DefaultBattleSimulator {
  const loaded = new DefaultBattleSimulator();
  const saved = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(0)))!;
  expect(saved.bossTreeRules).toBe(16);
  loaded.fromSnapshot(saved, config);
  sim.drainEvents();
  loaded.drainEvents();
  const first = createHash('sha256');
  const second = createHash('sha256');
  for (let i = 0; i < steps; i++) {
    const traces = [sim, loaded].map((game) => {
      game.step(25, idle);
      const monsters = game.monsters.map(({ id, hp, x, y, summonerId, mvpSummon }) => [id, hp, x, y, summonerId, mvpSummon]);
      return [game.drainEvents(), monsters];
    });
    expect(traces[1], `tick ${i}`).toEqual(traces[0]);
    first.update(JSON.stringify(traces[0]));
    second.update(JSON.stringify(traces[1]));
  }
  expect(second.digest('hex')).toBe(first.digest('hex'));
  return loaded;
}

it.each(bosses)('$id 的召喚物存活時可正式續玩，保留 HP、來源與清場標記', (spec) => {
  const { sim, config, boss } = prepareRun(spec);
  armOnly(sim.bossAttacks, boss, 5, sim.elapsedMs);
  for (let i = 0; i < 120; i++) sim.step(25, idle);
  const minions = sim.monsters.filter(({ summonerId }) => summonerId === boss.id);
  expect(minions.map(({ defId }) => defId)).toEqual(Array(spec.count).fill(spec.minion));
  expect(minions.every(({ mvpSummon }) => mvpSummon)).toBe(true);
  minions[0]!.hp = Math.max(1, minions[0]!.hp - 77);
  const checkpoint = skillAtomSnapshotSchema.parse(sim.toSnapshot(0).skillAtomState);
  expect(checkpoint.monsters.filter(({ summonerId }) => summonerId === boss.id)).toHaveLength(spec.count);
  const loaded = validateRoundTrip(sim, config, 32);
  expect(loaded.monsters.filter(({ summonerId }) => summonerId === boss.id)).toHaveLength(spec.count);
});

it('巴風特在淡出與落點顯示前可正式續玩，後續命中與原局一致', () => {
  const { sim, config, boss } = prepareRun(bosses[1]);
  armOnly(sim.bossAttacks, boss, 4, sim.elapsedMs);
  for (let i = 0; i < 105; i++) sim.step(25, idle);
  expect(sim.bossAttacks.captureTree(boss)?.queue.some(({ type }) => type === 'blinkLand')).toBe(true);
  const loaded = validateRoundTrip(sim, config, 70);
  expect(loaded.bossAttacks.captureTree(loaded.monstersById.get(boss.id)!)?.queue).toEqual([]);
});

it('巴風特只在新版狩獵發動長距離衝鋒，預警存檔後沿路留下暗影', () => {
  const current = arena('baphomet', { huntVersion: 2 });
  const legacy = arena('baphomet', { huntVersion: 1 });
  const target = { x: 2200, y: 1600 };
  for (const trial of [current, legacy]) armOnly(trial.controller, trial.boss, 2, 0);
  expect(legacy.step(3000, target)?.bossTelegraphs).toEqual([]);
  expect(legacy.step(3100)?.bossTelegraphs?.[0]).toMatchObject({ kind: 'line', radius: 560, width: 110 });
  expect(current.step(3000, target)?.bossTelegraphs?.[0]).toMatchObject({
    kind: 'line', radius: 700, width: 140, remainingMs: 1000,
  });
  const { controller, boss } = current;
  const saved = bossTreeSnapshotSchema.parse(JSON.parse(JSON.stringify(controller.captureTree(boss))));
  controller.restoreTree(boss, saved, 3000);
  for (let time = 4000; time <= 4300; time += 10) current.step(time, target);
  const zones = bossTreeSnapshotSchema.parse(controller.captureTree(boss)).zones!;
  expect(zones).toHaveLength(3);
  expect(zones.every(zone => zone.style === 'ink' && zone.totalMs === 3500)).toBe(true);
  expect(zones[0]!.x).toBeLessThan(zones[2]!.x);
  expect(current.hits.length).toBeGreaterThan(0);
});
