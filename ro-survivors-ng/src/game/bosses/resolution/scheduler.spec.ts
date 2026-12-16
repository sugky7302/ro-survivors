import { expect, it } from 'vitest';

import { DEFAULT_DIFFICULTY } from '../../difficulty/difficulty.catalog';
import { createRuntimeMonster } from '../../spawning/wave-spawner';
import { createBrain } from '../boss-brain';
import { BossBattleState, type BossAttackHost } from '../boss-state';
import { advanceBossTimeline } from './scheduler';
import { moveTreeWarning, removeTreeWarning } from './warnings';

const area = { kind: 'circle', x: 500, y: 500, radius: 100 } as const;

/** 用真實首領的空白佇列單獨測試排程，不觸發自動選招。 */
function setup() {
  const battle = new BossBattleState();
  const monster = createRuntimeMonster({
    defId: 'strouf', id: 1, x: 500, y: 500, elapsedSec: 0, difficulty: DEFAULT_DIFFICULTY,
    stageTier: 1, gemExpMult: 1, elite: false,
  })!;
  const brain = createBrain(battle, monster, 0, true, false, true);
  const output: string[] = [];
  const host: BossAttackHost = {
    nowMs: 100, bounds: { width: 1500, height: 1500, spawnX: 500, spawnY: 500 },
    cadence: 1, gcdMultiplier: 1, allowSummons: true, endless: false,
    target: () => area,
    emit: (event) => { output.push(event.type); },
    hurt: (_amount, _trueDamage, _source, skillKey) => { output.push(skillKey ?? 'hit'); },
    spawn: () => true,
    spawnBellGuardian: () => undefined,
  };
  return { battle, monster, brain, host, queue: brain.tree!.queue, output };
}

it('同時刻追加的命中排在既有工作之後，未到期工作留在佇列', () => {
  const { battle, monster, brain, host, queue, output } = setup();
  queue.push(
    { type: 'warn', at: 100, handle: 1, area, windupMs: 0, multiplier: 1, fx: 'quiet', pose: false, skillKey: 'first' },
    { type: 'goldDrop', at: 100, handle: 2, area },
    { type: 'pose', at: 101, handle: 3 },
  );
  advanceBossTimeline(battle, monster, brain, host);
  expect(output).toEqual(['boss_area_fx', 'first']);
  expect(brain.warnings).toEqual([]);
  expect(queue).toEqual([{ type: 'pose', at: 101, handle: 3 }]);
});

it('跨過多筆工作時先推進移動與牽引，最後補到當前時間', () => {
  const { battle, monster, brain, host, queue } = setup();
  const observations: number[][] = [];
  let pulls = 0;
  queue.push(
    { type: 'hop', at: 0, handle: 1, to: { x: 700, y: 500 }, durationMs: 200, height: 60 },
    { type: 'vortex', at: 0, handle: 2, center: { x: 550, y: 500 }, radius: 150, speed: 100, style: 'vortex' },
    { type: 'goldDrop', at: 25, handle: 3, area },
    { type: 'goldDrop', at: 75, handle: 4, area },
  );
  advanceBossTimeline(battle, monster, brain, {
    ...host,
    pullPlayer: () => { pulls++; },
    emit: () => { observations.push([monster.x, pulls]); },
  });
  expect(observations).toEqual([[525, 1], [575, 2]]);
  expect([monster.x, pulls, brain.zones[0]?.pulledAt]).toEqual([600, 3, 100]);
});

it('取消預警後，即使佇列仍有命中工作也不會產生傷害或火區', () => {
  const { battle, monster, brain, host, queue, output } = setup();
  queue.push({ type: 'warn', at: 50, handle: 1, area, windupMs: 100, multiplier: 1, fx: 'quiet', pose: true, fireMs: 500 });
  advanceBossTimeline(battle, monster, brain, host);
  expect(removeTreeWarning(brain, brain.warnings[0]!.id)).toBe(true);
  advanceBossTimeline(battle, monster, brain, { ...host, nowMs: 150 });
  expect(output).toEqual([]);
  expect(brain.zones).toEqual([]);
  expect(queue).toEqual([]);
});

it('首領在結算中死亡時，停止同時刻的後續工作及剩餘移動', () => {
  const { battle, monster, brain, host, queue, output } = setup();
  queue.push(
    { type: 'hop', at: 0, handle: 1, to: { x: 700, y: 500 }, durationMs: 200, height: 60 },
    { type: 'zoneHit', at: 50, handle: 2, area, multiplier: 1 },
    { type: 'goldDrop', at: 50, handle: 3, area },
  );
  advanceBossTimeline(battle, monster, brain, { ...host, hurt: () => { monster.dead = true; } });
  expect(monster.x).toBe(550);
  expect(output).toEqual([]);
  expect(queue.map((task) => task.type)).toEqual(['goldDrop']);
});

it.each([true, false])('同一施法共用一次反擊，第一段閃避為 %s', dodgeFirst => {
  const { battle, monster, brain, host, queue } = setup();
  const warning = { type: 'warn', at: 0, area, multiplier: 1, fx: 'quiet', pose: false } as const;
  queue.push({ ...warning, handle: 1, windupMs: 500 }, { ...warning, handle: 1, windupMs: 5000 },
    { ...warning, handle: 2, windupMs: 6000 });
  const counters: string[] = [];
  let x = 500;
  const player: BossAttackHost = {
    ...host, target: () => ({ x, y: 500 }),
    hurt: (_damage, _trueDamage, _source, _skill, claim) => { if (claim?.()) counters.push('hit'); },
    dodgeCounter: claim => { if (claim()) counters.push('dodge'); },
  };
  advanceBossTimeline(battle, monster, brain, player);
  x = dodgeFirst ? 700 : 500;
  advanceBossTimeline(battle, monster, brain, { ...player, nowMs: 500 });
  expect(brain.tree!.counteredHandles?.has(1)).toBe(true);
  x = dodgeFirst ? 500 : 700;
  advanceBossTimeline(battle, monster, brain, { ...player, nowMs: 5000 });
  expect(counters).toEqual([dodgeFirst ? 'dodge' : 'hit']);
  expect(brain.tree!.counteredHandles?.size).toBe(0);
  x = 700;
  advanceBossTimeline(battle, monster, brain, { ...player, nowMs: 6000 });
  expect(counters).toEqual([dodgeFirst ? 'dodge' : 'hit', 'dodge']);
});

it('未覆蓋玩家、零傷害、取消及自行移開的預警都不能觸發反擊', () => {
  const { battle, monster, brain, host, queue } = setup();
  const warning = { type: 'warn', at: 0, area, multiplier: 1, windupMs: 500, fx: 'quiet', pose: false } as const;
  queue.push({ ...warning, handle: 1, area: { ...area, x: 100 } }, { ...warning, handle: 2, multiplier: 0 },
    { ...warning, handle: 3 }, { ...warning, handle: 4 });
  const player = { ...host, dodgeCounter: () => { throw Error('無有效閃避'); } };
  advanceBossTimeline(battle, monster, brain, player);
  removeTreeWarning(brain, brain.warnings[2]!.id);
  moveTreeWarning(brain, brain.tree!, brain.warnings[2]!.id, { x: 100, y: 500 });
  advanceBossTimeline(battle, monster, brain, { ...player, nowMs: 500, target: () => ({ x: 700, y: 500 }) });
  expect(queue).toHaveLength(0);
});
