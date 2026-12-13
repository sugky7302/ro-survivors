import { expect, it, vi } from 'vitest';

import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import * as catalog from '../monsters/boss-trees.catalog';
import schema from '../monsters/boss-trees.schema';
import { createRuntimeMonster } from '../spawning/wave-spawner';
import type { BossAttackHost } from './boss-state';
import { bossTreeSnapshotSchema, encodeBossTreeSnapshot } from './boss-tree-snapshot';
import { BossAttackController } from './controller';

const point = { x: 505, y: 500 };
const brush = { width: 40, paintMs: 200, lingerMs: 800, damage: 1, residueDamage: 0.25,
  sound: { sound: 'waves', volume: 0.2, limit: 1 } } as const;
const pattern = { type: 'PathPattern', id: 'glyph', scale: 10, sketchMs: 200, intervalMs: 100,
  pattern: [[[0, 0], [4, 0]], [[0, 1], [4, 1]]], brush };
const curve = { reach: 150, bend: 30, steps: 5, sketchMs: 250, brush };
const aim = { type: 'AimedStrokes', id: 'track', count: 2, intervalMs: 350, curve };
const vision = { type: 'Circle', id: 'eyes', atTarget: true, radius: 30, style: 'quiet',
  windupMs: 100, multiplier: 0.5, vision: { radius: 20, distance: 80, durationMs: 500, intervalMs: 100,
    damage: 0.2, announcement: 'battle.announcement.washTheInkOffInTheWater', sound: brush.sound } };
const corridor = { type: 'MovingCorridor', id: 'walk', sketchMs: 150, stride: 10, turn: 0.3, speed: 70,
  outer: 500, corridor: { width: 50, length: 120, durationMs: 1000, intervalMs: 100, damage: 0.5 } };

/** 將新動作組合交給其他首領，以低血量分支測試中途取消。 */
function definition(children: unknown[]) {
  return { $schema: './boss-trees.schema.json', $source: '跨場地筆畫', schemaVersion: 1,
    trees: [{ monsterId: 'strouf', revision: 1, attacks: [
      { id: 'combo', nameKey: 'test', cooldownMs: 15000, range: 2000, lockMs: 0,
        root: { id: 'combo.effect', type: 'Sequence', children } },
    ], root: { id: 'choose', type: 'Selector', policy: 'priority', children: [
      { id: 'stop', type: 'Sequence', children: [
        { id: 'low', type: 'Condition', kind: 'HpRatio', op: 'lte', value: 0.1 },
        { id: 'rest', type: 'Action', kind: 'Wait', durationMs: 1000, holdMovement: false },
      ] },
      { id: 'cast', type: 'Action', kind: 'Cast', attack: 'combo', join: 'finished' },
    ] } }],
  };
}

/** 使用真正的首領排程與碰撞，只在建立施放者時替換招式目錄。 */
function castCombo() {
  const monster = createRuntimeMonster({ id: 2, defId: 'strouf', x: 500, y: 500, elapsedSec: 0,
    difficulty: DEFAULT_DIFFICULTY, stageTier: 1, gemExpMult: 1, elite: false })!;
  const host: BossAttackHost = {
    nowMs: 3000, bounds: { width: 1500, height: 1500, spawnX: 500, spawnY: 500 },
    cadence: 1, gcdMultiplier: 0, allowSummons: true, endless: false,
    target: () => point, emit: vi.fn(), hurt: vi.fn(), spawn: vi.fn(() => true), spawnBellGuardian: vi.fn(),
  };
  const controller = new BossAttackController();
  controller.reset(12);
  const data = schema.parse(definition([pattern, aim, vision, corridor])).trees[0]!;
  const lookup = vi.spyOn(catalog, 'bossTreeDefinition').mockReturnValue(data);
  try {
    controller.update(monster, host);
  } finally {
    lookup.mockRestore();
  }
  return { monster, host, snapshot: () => controller.captureTree(monster)!,
    tick: (at: number) => controller.update(monster, { ...host, nowMs: 3000 + at }) };
}

it('自訂折線依目標縮放。視野限制結算後保留下一筆瞄準需要的亂數', () => {
  const run = castCombo();
  expect(run.snapshot().traces?.[0]?.areas[0]).toMatchObject({ ...point, radius: 40, width: 40 });
  run.tick(100);
  expect(run.snapshot().inkVisionUntil).toBe(3600);
  expect(run.snapshot().randomByHandle).toHaveLength(1);
  run.tick(350);
  expect(run.snapshot().randomByHandle).toBeUndefined();
  expect(run.snapshot().queue.some((task) => task.type === 'startStroke' && task.at === 3600)).toBe(true);
  run.tick(600);
  expect(run.snapshot().inkVisionUntil).toBeUndefined();
});

it.each([50, 250])('在 %i ms 取消同次施放的預告、筆畫、視野與遮罩，不觸發到期效果', (at) => {
  const run = castCombo();
  run.tick(at);
  expect(run.snapshot().traces?.length).toBeGreaterThan(0);
  run.monster.hp = run.monster.maxHp * 0.05;
  run.tick(at + 1);
  expect(run.snapshot()).toMatchObject({ queue: [], traces: undefined, randomByHandle: undefined, inkVisionUntil: undefined });
  vi.mocked(run.host.hurt).mockClear();
  run.tick(2000);
  expect(run.host.hurt).not.toHaveBeenCalled();
});

it('拒絕舊腳本、無效路徑、錯誤召喚參照與展開後超量的軌跡', () => {
  expect(schema.safeParse(definition([pattern])).success).toBe(true);
  for (const node of [
    { id: 'old', type: 'InkEncounter', script: 'venomStrokes' },
    { ...pattern, pattern: [[[0, 0]]] }, { ...aim, curve: { ...curve, steps: 96 } },
    { ...corridor, stride: 0.1 }, { ...vision, vision: { ...vision.vision, intervalMs: 15 } },
    { type: 'RadialSummon', id: 'spawn', count: 2, minionId: 'missing_minion', start: 60, end: 120,
      bend: 20, bendAngle: 1.57, steps: 5, sketchMs: 100, brush },
    { type: 'Repeat', id: 'repeat', count: 65, child: pattern },
  ]) expect(schema.safeParse(definition([node])).success).toBe(false);
});

it('版本 1 保留已命中的筆畫與佔領進度。自訂參數不會被舊代碼覆蓋', () => {
  const snapshot = castCombo().snapshot();
  const base = { type: 'ink', at: 3500, handle: 1, skillKey: 'test' };
  const { sound: _sound, ...values } = brush;
  const stroke = { ...values, quiet: false, inkId: 7, points: [point, { x: 550, y: 500 }] };
  const queue = [
    { ...base, job: { kind: 'paint', stroke, elapsed: 120, hit: true } },
    { ...base, job: { kind: 'seal', traceId: 3, point, elapsed: 900, progress: 750 } },
  ];
  const saved = bossTreeSnapshotSchema.parse({ ...snapshot, queue });
  expect(saved.queue).toMatchObject([
    { type: 'paintStroke', elapsed: 120, hit: true, stroke: { sound: { sound: 'ef_poisonattack' } } },
    { type: 'capturePoint', elapsed: 900, progress: 750, seal: { radius: 70 } },
  ]);
  expect(encodeBossTreeSnapshot(saved)?.queue).toEqual(queue);
  const custom = saved.queue.map((task) => {
    if (task.type === 'paintStroke') return { ...task, stroke: { ...task.stroke, sound: brush.sound } };
    if (task.type === 'capturePoint') return { ...task, seal: { ...task.seal, radius: 81 } };
    return task;
  });
  const encoded = encodeBossTreeSnapshot({ ...saved, queue: custom });
  expect(bossTreeSnapshotSchema.parse(JSON.parse(JSON.stringify(encoded))).queue).toEqual(custom);
  expect(bossTreeSnapshotSchema.safeParse({ ...snapshot, queue: [{ ...base, job: { kind: 'paint' } }] }).success).toBe(false);
});
