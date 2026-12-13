import { expect, it } from 'vitest';

import { DEFAULT_DIFFICULTY } from '../../difficulty/difficulty.catalog';
import { createRuntimeMonster } from '../../spawning/wave-spawner';
import { createBrain } from '../boss-brain';
import { BossBattleState, type BossAttackHost } from '../boss-state';
import { advanceBossTimeline } from './scheduler';
import { removeTreeWarning } from './warnings';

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
