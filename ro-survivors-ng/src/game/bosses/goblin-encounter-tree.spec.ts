// @ts-expect-error 核心規格型別未載入 Node.js，測試使用 Node.js 的 SHA-256。
import { createHash } from 'node:crypto';
import { expect, it, vi } from 'vitest';

import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import type { BattleEvent } from '../events/battle-event';
import { createRuntimeMonster, type RuntimeMonster } from '../spawning/wave-spawner';
import * as catalog from '../monsters/boss-trees.catalog';
import schema from '../monsters/boss-trees.schema';
import type { BossAttackHost } from './boss-state';
import { bossDirectorSnapshotSchema, bossTreeSnapshotSchema, encodeBossTreeSnapshot } from './boss-tree-snapshot';
import { BossAttackController } from './controller';

const ids = ['goblin_leader', 'goblin_king', 'goblin_king_t'] as const;

/** 哥布林首領在普通關卡及王座的登記識別碼。 */
type GoblinId = (typeof ids)[number];

/** 推進哥布林場地。保持原有時鐘、旋刃、投擲、拉扯及實際命中。 */
function goblinTrial(id: GoblinId, seed: number, tier3 = false, tower = false) {
  const boss = createRuntimeMonster({ defId: id, id: 83, x: 2510, y: 2530, elapsedSec: 0,
    difficulty: DEFAULT_DIFFICULTY, stageTier: tier3 ? 3 : 1, gemExpMult: 1, elite: false })!;
  const controller = new BossAttackController();
  controller.reset(seed);
  let now = 0;
  let target: { x: number; y: number } | undefined;
  let events: (BattleEvent | unknown[])[] = [];
  const host = {
    get nowMs() { return now; },
    bounds: {
      width: 5120, height: 5120, spawnX: 2560, spawnY: 2560,
      ...(seed % 2 === 0 && { isWalkable: (x: number, y: number) => x < 2120 || x > 2165 || Math.abs(y - 2560) > 200 }),
    },
    cadence: 1, gcdMultiplier: 1, allowSummons: !tower, allowFieldOnlyAttacks: !tower, endless: tower,
    target: () => target,
    startThroneClock: id === 'goblin_king_t' ? () => events.push(['clock']) : undefined,
    emit: (event: BattleEvent) => { events.push(event); },
    hurt: (amount: number, trueDamage?: boolean, source?: RuntimeMonster, skillKey?: string) => {
      events.push(['hurt', amount, trueDamage, source?.id, skillKey]);
    },
    pullPlayer: (point: { x: number; y: number }) => { target = point; events.push(['pull', point.x, point.y]); },
    spawn: (def: string, x: number, y: number) => { events.push(['spawn', def, x, y]); return true; },
    spawnBellGuardian: () => undefined,
    geffen: {
      tier3, enemies: [boss], maxPlayerHp: 25_000, spawnMinion: () => undefined,
      despawnMinion: () => undefined, forcePlayer: () => undefined,
      slowPlayer: (factor: number, duration?: number) => { events.push(['slow', factor, duration]); },
    },
  };
  return {
    boss, controller,
    /** 保存精確的首領位置及王座排程，讓還原前後使用同一模擬時鐘。 */
    save() {
      return {
        now, boss: { ...boss, statuses: { ...boss.statuses } }, director: controller.captureTreeDirector(now),
        tree: controller.captureTree(boss), throne: controller.snapshotThrone(boss),
      };
    },
    /** 以 JSON 恢復招式、王座退場時鐘與亂數。 */
    resume(saved: { now: number; boss: RuntimeMonster; director: unknown; tree: unknown; throne: unknown }) {
      now = saved.now;
      Object.assign(boss, saved.boss);
      const state = JSON.parse(JSON.stringify({ director: saved.director, tree: saved.tree, throne: saved.throne }));
      controller.restoreTreeDirector(bossDirectorSnapshotSchema.parse(state.director));
      controller.restoreTree(boss, state.tree, now);
      controller.resumeThrone(boss, state.throne);
    },
    /** 回傳同一幀的完整事件、姿勢、位置與場地狀態。 */
    step(at: number) {
      now = at;
      events = [];
      const period = at % 6750;
      const x = period < 2400 ? 2660 : period < 4750 ? 2260 : 2820;
      target = at % 3300 < 3225 ? { x, y: 2560 + Math.sin(at / 840) * 180 } : undefined;
      const hold = controller.update(boss, host);
      return [at, hold, events, boss.x, boss.y, boss.facingX, boss.facingY, controller.view(boss, at)] as const;
    },
  };
}

/** 比較實際事件順序與區域資料。屬性的列舉順序不影響檢查。 */
function serialize(value: unknown): string {
  return JSON.stringify(value, (_key, entry: unknown) => {
    if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
      return Object.fromEntries(Object.entries(entry).sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0));
    }
    return entry;
  });
}

it.each([
  ['goblin_leader', 'hookPull'],
  ['goblin_leader', 'netFlight'],
  ['goblin_leader', 'spearFlight'],
  ['goblin_leader', 'landedSpear'],
  ['goblin_king', 'tridentArms'],
  ['goblin_king', 'siege'],
  ['goblin_king_t', 'volley'],
  ['goblin_king_t', 'landing'],
  ['goblin_king_t', 'retreat'],
  ['goblin_king_t', 'furyRing'],
] as const)('%s 於 %s 中斷後保留原本的工作順序', (id, checkpoint) => {
  const stop = id === 'goblin_king_t' ? 650_000 : 75_000;
  for (let seed = 1; seed <= 4; seed++) {
    const game = goblinTrial(id, seed, true);
    for (let at = 0; at <= stop; at += 50) {
      const row = game.step(at);
      const saved = game.save();
      const occurs = checkpoint === 'landing' || checkpoint === 'retreat'
        ? saved.throne?.mode === checkpoint
        : saved.tree?.queue.some((task) => task.type === 'goblin' && (task.job.kind === checkpoint ||
          (checkpoint === 'landedSpear' && task.job.kind === 'spearFlight' && task.job.elapsed > 760 && task.job.elapsed < 2600)));
      if (!occurs) continue;
      const continued = goblinTrial(id, seed, true);
      continued.resume(saved);
      expect(serialize(continued.controller.view(continued.boss, at))).toBe(serialize(row[7]));
      const digest = createHash('sha256');
      for (let ms = at + 50; ms <= at + 8400; ms += 50) {
        const before = game.step(ms);
        const after = continued.step(ms);
        const result = serialize(after);
        if (result !== serialize(before)) expect(after, `${checkpoint}, at=${ms}`).toEqual(before);
        digest.update(result).update('\n');
      }
      expect(digest.digest('hex'), checkpoint).toMatch(/^[a-f0-9]{64}$/);
      return;
    }
  }
  throw new Error(`找不到 ${id} 的 ${checkpoint} 存檔時點。`);
}, 30_000);

it('旋轉電臂往後推進時，已擷取的快照保留當時的計時', () => {
  const game = goblinTrial('goblin_king', 396);
  for (let at = 0; at <= 40_000; at += 50) {
    game.step(at);
    const saved = game.save();
    if (!saved.tree?.queue.some((task) => task.type === 'goblin' && task.job.kind === 'tridentArms')) continue;
    const fingerprint = serialize(saved);
    for (let ms = at + 50; ms < at + 700; ms += 50) game.step(ms);
    expect(serialize(saved)).toBe(fingerprint);
    return;
  }
  throw new Error('找不到電臂轉動的存檔時點。');
});

const spin = { id: 'spin', type: 'SpinningLine', windupMs: 80,
  spin: { radius: 320, width: 27, rim: 12, durationMs: 880, multiplier: 1.2 } };
const pull = { id: 'line', type: 'PullLine', length: 450, width: 48, windupMs: 100, multiplier: 0.5,
  pull: { durationMs: 135, distance: 78, radius: 125, windupMs: 380, multiplier: 1.7 } };
const throws = { id: 'burst', type: 'ThrowVolley', count: 2, intervalMs: 150,
  impact: { radius: 47, windupMs: 210, multiplier: 1.1 } };

/** 讓非哥布林首領使用自訂參數。低血量時搶占整次施放。 */
function siegeTree(children: unknown[]) {
  return { $schema: './boss-trees.schema.json', $source: '跨首領牽引測試', schemaVersion: 1,
    trees: [{ monsterId: 'strouf', revision: 1, attacks: [
      { id: 'combo', nameKey: 'test', cooldownMs: 15000, range: 2000, lockMs: 0,
        root: { id: 'combo.effect', type: 'Sequence', children } },
    ], root: { id: 'choose', type: 'Selector', policy: 'priority', children: [
      { id: 'stop', type: 'Sequence', children: [
        { id: 'low', type: 'Condition', kind: 'HpRatio', op: 'lte', value: 0.1 },
        { id: 'wait', type: 'Action', kind: 'Wait', durationMs: 1000, holdMovement: false },
      ] },
      { id: 'cast', type: 'Action', kind: 'Cast', attack: 'combo', join: 'finished' },
    ] } }],
  };
}

/** 同時執行旋轉、牽引和投擲，讓測試可在不同工作共存時存檔及取消。 */
function castSiegeTree() {
  const boss = createRuntimeMonster({ id: 2, defId: 'strouf', x: 500, y: 500, elapsedSec: 0,
    difficulty: DEFAULT_DIFFICULTY, stageTier: 1, gemExpMult: 1, elite: false })!;
  let target = { x: 730, y: 500 };
  const host: BossAttackHost = {
    nowMs: 3000, bounds: { width: 1500, height: 1500, spawnX: 500, spawnY: 500 },
    cadence: 1, gcdMultiplier: 0, allowSummons: true, endless: false,
    target: () => target, emit: vi.fn(), hurt: vi.fn(), spawn: () => true, spawnBellGuardian: () => undefined,
    pullPlayer: (next) => { target = next; },
  };
  const controller = new BossAttackController();
  controller.reset(12);
  const data = schema.parse(siegeTree([spin, pull, throws])).trees[0]!;
  const lookup = vi.spyOn(catalog, 'bossTreeDefinition').mockReturnValue(data);
  try {
    controller.update(boss, host);
  } finally {
    lookup.mockRestore();
  }
  return { host, boss, snapshot: () => controller.captureTree(boss)!,
    tick: (ms: number) => controller.update(boss, { ...host, nowMs: 3000 + ms }) };
}

it('跨首領組合的旋轉、牽引與投擲保留自訂參數。牽引不足一幀的尾段仍準時結算', () => {
  const game = castSiegeTree();
  game.tick(120);
  const state = bossTreeSnapshotSchema.parse(JSON.parse(JSON.stringify(encodeBossTreeSnapshot(game.snapshot()))));
  expect(state.queue).toEqual(expect.arrayContaining([
    expect.objectContaining({ job: expect.objectContaining({ kind: 'hookPull', settings: pull.pull }) }),
    expect.objectContaining({ job: expect.objectContaining({ kind: 'spinSpear', settings: spin.spin }) }),
    expect.objectContaining({ job: expect.objectContaining({ kind: 'startSpears', settings: throws.impact }) }),
  ]));
  game.tick(234);
  expect(game.snapshot().queue.some((task) => task.type === 'goblin' && task.job.kind === 'hookPull')).toBe(true);
  game.tick(235);
  expect(game.host.target()?.x).toBeCloseTo(578);
  expect(game.snapshot().queue).toContainEqual(expect.objectContaining({
    type: 'impact', at: 3615, area: { kind: 'circle', x: 500, y: 500, radius: 125 }, multiplier: 1.7,
  }));
});

it('搶占時清理該次施放的旋轉軌跡、牽引和投射物，並停止後續傷害', () => {
  const game = castSiegeTree();
  game.tick(120);
  expect(game.snapshot().traces).toHaveLength(2);
  expect(game.snapshot().spears).toHaveLength(1);
  game.boss.hp = game.boss.maxHp * 0.05;
  game.tick(121);
  expect(game.snapshot()).toMatchObject({ queue: [], traces: undefined, blades: undefined, spears: undefined });
  vi.mocked(game.host.hurt).mockClear();
  const target = game.host.target();
  game.tick(2000);
  expect(game.host.hurt).not.toHaveBeenCalled();
  expect(game.host.target()).toEqual(target);
});

it('拒絕舊分派、超量投擲、倒置的半徑及重複展開後無法保存的軌跡', () => {
  for (const atom of [
    { id: 'old', type: 'GoblinEncounter', script: 'hook' },
    { ...throws, count: 4 },
    { ...spin, spin: { ...spin.spin, rim: spin.spin.radius } },
    { ...spin, spin: { ...spin.spin, durationMs: 7 } },
    { id: 'repeat', type: 'Repeat', count: 65, child: { id: 'pair', type: 'Sequence', children: [spin, pull] } },
  ]) expect(schema.safeParse(siegeTree([atom])).success).toBe(false);
});
