// @ts-expect-error 核心規格型別未載入 Node.js，測試使用 Node.js 的 SHA-256。
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';

import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import type { BattleEvent } from '../events/battle-event';
import { createRuntimeMonster, type RuntimeMonster } from '../spawning/wave-spawner';
import { bossDirectorSnapshotSchema, bossTreeSnapshotSchema, captureBossTask } from './boss-tree-snapshot';
import { BossAttackController } from './controller';

const ids = ['osiris', 'hatii', 'stormy_knight', 'goblin_steamrider'] as const;

/** 金字塔、玩具工廠與蒸氣騎士的登記識別碼。 */
type WorkshopId = (typeof ids)[number];

/** 推進指定首領並收集位移、場地效果、冰凍判定和實際傷害。 */
function workshopTrial(id: WorkshopId, seed: number, tier3 = false, tower = false) {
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
    fieldStageId: tower ? 'endless' : id === 'osiris' ? 'pyramid' : id === 'goblin_steamrider' ? 'goblin_camp' : 'toy_factory',
    inflictPlayerStatus: (status: string, chance: number) => { events.push(['status', status, chance]); },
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
    /** 保存首領位置、亂數時鐘與待結算招式。 */
    save() {
      return {
        now, boss: { ...boss, statuses: { ...boss.statuses } }, director: controller.captureTreeDirector(now),
        tree: controller.captureTree(boss),
      };
    },
    /** 以 JSON 恢復招式、場地及亂數。 */
    resume(saved: { now: number; boss: RuntimeMonster; director: unknown; tree: unknown }) {
      now = saved.now;
      Object.assign(boss, saved.boss);
      const state = JSON.parse(JSON.stringify({ director: saved.director, tree: saved.tree }));
      controller.restoreTreeDirector(bossDirectorSnapshotSchema.parse(state.director));
      controller.restoreTree(boss, state.tree, now, host.fieldStageId);
    },
    /** 回傳同一幀的完整事件、姿勢、位置與場地狀態。 */
    step(at: number) {
      now = at;
      events = [];
      const period = at % 6750;
      const x = period < 2400 ? 2580 : period < 4750 ? 2260 : 2820;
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
  ['osiris', 'tombRings'],
  ['hatii', 'coldBolt'],
  ['hatii', 'frostVortex'],
  ['hatii', 'glacialLeap'],
  ['stormy_knight', 'stormVortex'],
  ['stormy_knight', 'frostNova'],
  ['stormy_knight', 'knockback'],
  ['stormy_knight', 'trailBurst'],
  ['goblin_steamrider', 'dashStep'],
  ['goblin_steamrider', 'steamBoard'],
] as const)('%s 在 %s 續玩後的事件維持一致', (id, checkpoint) => {
  for (let seed = 1; seed <= 8; seed++) {
    const game = workshopTrial(id, seed, true);
    for (let at = 0; at <= 70_000; at += 50) {
      const row = game.step(at);
      const saved = game.save();
      const occurs = checkpoint === 'glacialLeap' ? saved.tree?.motion?.kind === 'jump'
        : checkpoint === 'tombRings' ? saved.tree?.queue.some((task) => 'fx' in task && task.fx === 'pyramidRings')
        : checkpoint === 'frostVortex' || checkpoint === 'stormVortex' ? saved.tree?.zones?.some((zone) => zone.style === 'vortex')
          : saved.tree?.queue.some((task) => {
            if (checkpoint === 'coldBolt') return task.type === 'aim' && task.fx === 'coldBolt';
            if (checkpoint === 'frostNova') return task.type === 'warn' && task.fx === 'frostNova';
            if (checkpoint === 'steamBoard') return task.type === 'warn' && task.centerEffect?.fx === 'waterRing';
            return task.type === checkpoint;
          });
      if (!occurs) continue;
      const continued = workshopTrial(id, seed, true);
      continued.resume(saved);
      expect(serialize(continued.controller.view(continued.boss, at))).toBe(serialize(row[7]));
      const digest = createHash('sha256');
      for (let ms = at + 50; ms <= at + 9000; ms += 50) {
        const original = game.step(ms);
        const loaded = continued.step(ms);
        const result = serialize(loaded);
        if (result !== serialize(original)) expect(loaded, `${checkpoint}, at=${ms}`).toEqual(original);
        digest.update(result).update('\n');
      }
      expect(digest.digest('hex'), checkpoint).toMatch(/^[a-f0-9]{64}$/);
      return;
    }
  }
  throw new Error(`找不到 ${id} 的 ${checkpoint} 存檔時點。`);
}, 30_000);

it('讀取版本 1 工作時保留施放識別、鎖定座標、格序及已抽取的素材', () => {
  const game = workshopTrial('goblin_steamrider', 1);
  game.step(0);
  const old = { type: 'workshop', at: 500, handle: 7, skillKey: 'saved' };
  const center = { x: 300, y: 400 };
  const queue = [
    { ...old, job: { kind: 'coldBolt', fallback: center, dx: 12, dy: -7 } },
    { ...old, job: { kind: 'driftWarning', from: center, to: { x: 360, y: 400 },
      windupMs: 310, fx: 'str_firehit3', first: true } },
    { ...old, job: { kind: 'steamBoard', center, wave: 1 } },
    { ...old, job: { kind: 'windPush', elapsed: 120, angle: 0.2 } },
  ];
  const tree = game.save().tree;
  const saved = bossTreeSnapshotSchema.parse({ ...tree, queue });
  expect(saved.queue).toMatchObject([
    { type: 'aim', fallback: center, dx: 12, dy: -7, onHit: { kind: 'slow', factor: 0.35, durationMs: 1800 } },
    { type: 'warn', area: { radius: 60 }, endpointEffect: { fx: 'str_firehit3', sound: { sound: 'ef_firehit' } },
      zone: { damage: { delayMs: 150 } } },
    { center: { x: 300, y: 270 } }, { center: { x: 170, y: 400 } },
    { center: { x: 430, y: 400 } }, { center: { x: 300, y: 530 } },
    { type: 'knockback', elapsed: 120, angle: 0.2, push: { distance: 140, stepMs: 20 } },
  ]);
  for (const task of saved.queue) expect(task).toMatchObject({ at: 500, handle: 7, skillKey: 'saved' });
  expect(bossTreeSnapshotSchema.parse(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
  for (const job of [{ kind: 'steamBoard', center, wave: 4 }, { kind: 'windPush', elapsed: 121, angle: 0.2 }]) {
    expect(bossTreeSnapshotSchema.safeParse({ ...tree, queue: [...queue, { ...old, job }] }).success).toBe(false);
  }
});

it('區分舊版隱含的黑泡泡、明確停用的演出與尚未結算的寒冰區域', () => {
  const game = workshopTrial('osiris', 1, true);
  game.step(0);
  const ring = { type: 'warn', at: 300, handle: 1, fx: 'pyramidRings', windupMs: 1500, pose: true,
    multiplier: 0, trueDamage: 0.3, area: { kind: 'ring', x: 20, y: 10, radius: 140, innerRadius: 0 } } as const;
  const frost = { type: 'warn', at: 400, handle: 2, fx: 'frostNova', pose: true, multiplier: 1,
    area: { kind: 'circle', x: 40, y: 80, radius: 220 }, windupMs: 800, workshopCue: { kind: 'frostVortex' } };
  const { queue } = bossTreeSnapshotSchema.parse({ ...game.save().tree, queue: [ring, captureBossTask(ring), frost] });
  expect(queue).toMatchObject([
    { pointEffect: { fx: 'blackBubble', points: [{ x: 20, y: 10 }], radius: 140 } },
    { pointEffect: null },
    { onHit: { kind: 'slow', factor: 0.5, durationMs: 2400 }, zone: { slow: 0.35, damage: { delayMs: 300 } } },
  ]);
});

it('蒸氣騎士死亡時清除漂移警示及尚未結算的火區傷害', () => {
  const game = workshopTrial('goblin_steamrider', 2);
  for (let at = 0; at < 70_000; at += 50) {
    game.step(at);
    const saved = game.save();
    if (!saved.tree?.queue.some((task) => task.type === 'dashStep')
      || !saved.tree.zones?.some((zone) => zone.style === 'fire')) continue;
    game.boss.dead = true;
    for (let ms = at + 50; ms < at + 4500; ms += 50) expect(game.step(ms)[2]).toEqual([]);
    expect(game.controller.view(game.boss, at + 4500)).toBeUndefined();
    return;
  }
  throw new Error('找不到漂移與火區同時存在的時點。');
});
