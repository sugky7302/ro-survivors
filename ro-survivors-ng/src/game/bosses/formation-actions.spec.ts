import { expect, it, vi } from 'vitest';

import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import * as catalog from '../monsters/boss-trees.catalog';
import schema from '../monsters/boss-trees.schema';
import { createRuntimeMonster } from '../spawning/wave-spawner';
import type { BossAttackHost } from './boss-state';
import { bossTreeSnapshotSchema, encodeBossTreeSnapshot } from './boss-tree-snapshot';
import { BossAttackController } from './controller';

const trail = { id: 'trail', type: 'TrackingTrail', count: 2,
  segment: { maxTurn: 0.1, intervalMs: 60, windupMs: 200, width: 18, length: 36, multiplier: 1.25 } };
const blade = { id: 'toss', type: 'ThrowBlade', length: 80, width: 20, windupMs: 40,
  flight: { durationMs: 80, multiplier: 1.5 } };
const blades = { id: 'return', type: 'ReturningBlades', delayMs: 180, count: 3,
  fan: { length: 70, radius: 14, flightMs: 80, pauseMs: 40, windupMs: 60, multiplier: 1.75 } };
const waves = { id: 'quake', type: 'SafeRingWaves', count: 2, width: 20, spacing: 30, halfAngle: 0.8,
  minTurn: 0.3, turnSpread: 1, intervalMs: 300, windupMs: 100, multiplier: 2 };

/** 在非犬妖首領身上組合招式。低血量時由高優先序的等待動作取消施放。 */
function definition(children: unknown[], monsterId = 'strouf') {
  return { $schema: './boss-trees.schema.json', $source: '隊形與追蹤測試', schemaVersion: 1,
    trees: [{ monsterId, revision: 1, attacks: [
      { id: 'combo', nameKey: 'test', cooldownMs: 10000, range: 800, lockMs: 0,
        root: { id: 'combo.effect', type: 'Sequence', children } },
    ], root: { id: 'choose', type: 'Selector', policy: 'priority', children: [
      { id: 'halt', type: 'Sequence', children: [
        { id: 'low', type: 'Condition', kind: 'HpRatio', op: 'lte', value: 0.1 },
        { id: 'rest', type: 'Action', kind: 'Wait', durationMs: 1000, holdMovement: false },
      ] },
      { id: 'cast', type: 'Action', kind: 'Cast', attack: 'combo', join: 'finished' },
    ] } }],
  };
}

/** 每種組合使用不同的首領識別碼，避免沿用其他測試的編譯快取。 */
function cast(defId: string, children: unknown[]) {
  const monster = createRuntimeMonster({ id: 1, defId, x: 500, y: 500, elapsedSec: 0,
    difficulty: DEFAULT_DIFFICULTY, stageTier: 1, gemExpMult: 1, elite: false })!;
  const host: BossAttackHost = {
    nowMs: 3000, bounds: { width: 1500, height: 1500, spawnX: 500, spawnY: 500 },
    cadence: 1, gcdMultiplier: 0, allowSummons: true, endless: false,
    target: () => ({ x: 540, y: 500 }), emit: vi.fn(), hurt: vi.fn(), spawn: vi.fn(), spawnBellGuardian: vi.fn(),
  };
  const controller = new BossAttackController();
  controller.reset(7);
  const data = schema.parse(definition(children, defId)).trees[0]!;
  const lookup = vi.spyOn(catalog, 'bossTreeDefinition').mockReturnValue(data);
  try {
    controller.update(monster, host);
  } finally {
    lookup.mockRestore();
  }
  return { monster, host, snapshot: () => controller.captureTree(monster)!,
    tick: (at: number) => controller.update(monster, { ...host, nowMs: host.nowMs + at }) };
}

it('非犬妖首領能使用自訂追蹤步距與安全角度，兩種設定都能存入待執行工作', () => {
  const run = cast('strouf', [trail, waves]);
  const saved = bossTreeSnapshotSchema.parse(JSON.parse(JSON.stringify(encodeBossTreeSnapshot(run.snapshot()))));
  expect(saved.queue).toContainEqual(expect.objectContaining({ at: 3060, job: expect.objectContaining({
    kind: 'axeTrack', from: { x: 536, y: 500 }, count: 2, segment: trail.segment,
  }) }));
  expect(saved.queue).toContainEqual(expect.objectContaining({
    at: 3300, area: expect.objectContaining({ kind: 'ring', radius: 80, innerRadius: 60 }),
    koboldCue: expect.objectContaining({ kind: 'seismic', halfAngle: 0.8 }),
  }));
  run.tick(60);
  expect(run.snapshot().queue.filter((task) => task.type === 'impact' && task.area.kind === 'line')).toHaveLength(2);
  expect(run.snapshot().queue.some((task) => task.type === 'kobold')).toBe(false);
});

it('單獨投擲時只命中一次，到達終點即清除旋刃', () => {
  const run = cast('drake', [blade]);
  run.tick(80);
  expect(run.snapshot().blades).toMatchObject([{ x: 540, y: 500, radius: 10 }]);
  run.tick(120);
  expect(run.snapshot().blades).toBeUndefined();
  expect(run.host.hurt).toHaveBeenCalledTimes(1);
});

it('同次施放保留投擲落點至往返旋刃起手，取消能清除旋刃與受傷反擊', () => {
  const run = cast('wanderer', [blade, blades, { id: 'counter', type: 'CounterWindow', durationMs: 2500 }]);
  run.tick(120);
  expect(run.snapshot().blades).toMatchObject([{ x: 580, y: 500 }]);
  expect(run.snapshot().randomByHandle).toHaveLength(1);
  run.tick(260);
  expect(run.snapshot().blades).toHaveLength(3);
  expect(run.snapshot().randomByHandle).toBeUndefined();
  expect(run.snapshot().reactiveGuard).toBeDefined();
  run.monster.hp = run.monster.maxHp * 0.05;
  run.tick(261);
  expect(run.snapshot()).toMatchObject({ blades: undefined, queue: [], reactiveGuard: undefined });
});

it('拒絕舊腳本、超出快照的刀刃數、無法對齊的移動步距、無效缺口與過量預警', () => {
  const many = { type: 'Repeat', id: 'many', count: 128, child: { ...waves, count: 16 } };
  for (const invalid of [
    { type: 'KoboldEncounter', script: 'leaderSpin', id: 'old' },
    { ...blades, count: 9 },
    { ...blades, fan: { ...blades.fan, pauseMs: 1 } },
    { ...blade, flight: { ...blade.flight, durationMs: 25 } },
    { id: 'gap', type: 'TriangleGap', radius: 10, gap: 50, width: 8, windupMs: 500, centerMs: 900, multiplier: 1 },
    { type: 'Repeat', id: 'again', count: 2, child: many },
  ]) expect(schema.safeParse(definition([invalid])).success).toBe(false);
});

const sticky = { id: 'scatter', type: 'StickyVolley', count: 2, intervalMs: 120,
  shot: { minDistance: 12, spread: 5, radius: 38, windupMs: 750, multiplier: 1.3,
    projectileRadius: 10, height: 33, spin: 0.2 } };
const spin = { id: 'spin', type: 'SpinningLine', windupMs: 200,
  spin: { radius: 250, width: 40, rim: 15, durationMs: 1300, multiplier: 2.4 } };

it('散射、往返旋刃與旋轉預警共用一次施放。最後一次取樣後才釋放亂數', () => {
  const run = cast('bacsojin', [sticky, blades, spin]);
  run.tick(120);
  expect(run.snapshot().randomByHandle).toHaveLength(1);
  run.tick(180);
  expect(run.snapshot().randomByHandle).toBeUndefined();
  expect(run.snapshot().queue).toContainEqual(expect.objectContaining({
    type: 'kobold', job: expect.objectContaining({ kind: 'fanTick', count: 3 }),
  }));
  run.tick(280);
  expect(run.snapshot().blades).toHaveLength(3);
  expect(run.snapshot().traces).toHaveLength(1);
  run.monster.hp = run.monster.maxHp * 0.05;
  run.tick(281);
  expect(run.snapshot()).toMatchObject({ queue: [], blades: undefined, traces: undefined });
  vi.mocked(run.host.hurt).mockClear();
  run.tick(3000);
  expect(run.host.hurt).not.toHaveBeenCalled();
});

it('巢狀重複的區域和軌跡分開計數。各自可存入 128 筆，超過時拒絕整棵樹', () => {
  const zones = { type: 'Repeat', id: 'zones', count: 64, child: sticky };
  const traces = { type: 'Repeat', id: 'traces', count: 128, child: spin };
  expect(schema.safeParse(definition([zones, traces])).success).toBe(true);
  expect(schema.safeParse(definition([zones, { ...sticky, id: 'extra' }])).success).toBe(false);
  expect(schema.safeParse(definition([traces, { ...spin, id: 'extra' }])).success).toBe(false);
});

it('搶占後停止進行中的衝鋒，後續預警不得再推動首領', () => {
  const charge = { id: 'rush', type: 'ChargeToOffset', length: 100, delayMs: 0,
    charge: { width: 20, windupMs: 50, durationMs: 300, multiplier: 1 } };
  const run = cast('orc_hero', [charge, waves]);
  run.tick(100);
  expect(run.snapshot().motion).toBeDefined();
  run.monster.hp = run.monster.maxHp * 0.05;
  run.tick(110);
  expect(run.snapshot().motion).toBeUndefined();
  const stopped = run.monster.x;
  run.tick(500);
  expect(run.monster.x).toBe(stopped);
});

it('直接掛在行為樹的動作也必須驗證召喚參照', () => {
  const data = definition([waves]);
  const atom = { id: 'spawn', type: 'RadialSummon', count: 1, minionId: 'missing_minion',
    start: 60, end: 120, bend: 20, bendAngle: 1.5, steps: 5, sketchMs: 250,
    brush: { width: 40, paintMs: 200, lingerMs: 800, damage: 1, residueDamage: 0.25,
      sound: { sound: 'waves', volume: 0.2, limit: 1 } } };
  const root = { type: 'Action', id: 'direct', kind: 'Atom', atom };
  const custom = { ...data, trees: [{ ...data.trees[0], root }] };
  expect(schema.safeParse(custom).success).toBe(false);
  atom.minionId = 'ink_snake';
  expect(schema.safeParse(custom).success).toBe(true);
});
