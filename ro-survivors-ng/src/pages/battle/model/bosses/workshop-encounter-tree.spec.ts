// @ts-expect-error Angular 規格型別只載入 Vitest，測試使用 Node.js 的 SHA-256。
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';

import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import type { BattleEvent } from '../battle-state';
import { createRuntimeMonster, type RuntimeMonster } from '../spawning/wave-spawner';
import { bossDirectorSnapshotSchema } from './boss-tree-snapshot';
import { BossAttackController } from './controller';

const ids = ['osiris', 'hatii', 'stormy_knight', 'goblin_steamrider'] as const;

/** 金字塔、玩具工廠與蒸氣騎士的登記識別碼。 */
type WorkshopId = (typeof ids)[number];

/** 推進指定首領並收集位移、場地效果、冰凍判定和實際傷害。 */
function workshopTrial(id: WorkshopId, seed: number, rules: 13 | 14 | 15, tier3 = false, tower = false) {
  const boss = createRuntimeMonster({ defId: id, id: 83, x: 2510, y: 2530, elapsedSec: 0,
    difficulty: DEFAULT_DIFFICULTY, stageTier: tier3 ? 3 : 1, gemExpMult: 1, elite: false })!;
  const controller = new BossAttackController();
  controller.reset(seed, rules);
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
    fieldStageId: tower ? 'endless' : id === 'osiris' ? 'pyramid' : id === 'goblin_steamrider' ? 'goblin' : 'xmas',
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

it.each(ids)('%s 使用同種子保留招式時序、位置和事件順序', (id) => {
  for (const tier3 of id === 'osiris' ? [false, true] : [false]) {
    const digest = createHash('sha256');
    const casts = new Set<string>();
    for (let seed = 1; seed <= 8; seed++) {
      const before = workshopTrial(id, seed, 13, tier3);
      const candidate = workshopTrial(id, seed, 14, tier3);
      const step = seed % 2 === 0 ? 50 : 37;
      for (let at = 0; at <= 93_000; at += step) {
        const original = before.step(at);
        const next = candidate.step(at);
        const serialized = serialize(next);
        if (serialized !== serialize(original)) expect(next, `seed=${seed} tier3=${tier3} at=${at}`).toEqual(original);
        for (const event of next[2]) if (!Array.isArray(event) && event.type === 'boss_cast') casts.add(event.nameKey);
        digest.update(serialized).update('\n');
      }
      expect(candidate.controller.hasTree(candidate.boss)).toBe(true);
    }
    expect(casts.size).toBe(id === 'osiris' ? 4 + Number(tier3) : id === 'stormy_knight' ? 4 : 3);
    console.info(id + '-' + tier3, digest.digest('hex'));
  }
}, 35_000);

it.each([
  ['osiris', 'tombRings'],
  ['hatii', 'coldBolt'],
  ['hatii', 'frostVortex'],
  ['hatii', 'glacialLeap'],
  ['stormy_knight', 'stormVortex'],
  ['stormy_knight', 'windPush'],
  ['stormy_knight', 'galeBurst'],
  ['goblin_steamrider', 'driftDash'],
  ['goblin_steamrider', 'steamBoard'],
] as const)('%s 在 %s 續玩後的事件維持一致', (id, checkpoint) => {
  for (let seed = 1; seed <= 8; seed++) {
    const game = workshopTrial(id, seed, 14, true);
    for (let at = 0; at <= 70_000; at += 50) {
      const row = game.step(at);
      const saved = game.save();
      const occurs = checkpoint === 'glacialLeap' ? saved.tree?.motion?.kind === 'jump'
        : checkpoint === 'tombRings' ? saved.tree?.queue.some((task) => 'fx' in task && task.fx === 'pyramidRings')
        : checkpoint === 'frostVortex' || checkpoint === 'stormVortex' ? saved.tree?.zones?.some((zone) => zone.style === 'vortex')
          : saved.tree?.queue.some((task) => task.type === 'workshop' && task.job.kind === checkpoint);
      if (!occurs) continue;
      const continued = workshopTrial(id, seed, 14, true);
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
      console.info(checkpoint, digest.digest('hex'));
      return;
    }
  }
  throw new Error(`找不到 ${id} 的 ${checkpoint} 存檔時點。`);
}, 30_000);

it('塔樓保留四隻首領的原有路徑', () => {
  for (const id of ids) {
    const old = workshopTrial(id, 5, 13, true, true);
    const candidate = workshopTrial(id, 5, 14, true, true);
    for (let at = 0; at < 22_000; at += 75) expect(candidate.step(at)).toEqual(old.step(at));
    expect(candidate.controller.hasTree(candidate.boss)).toBe(false);
  }
});

it('蒸氣騎士死亡時清除漂移警示及尚未結算的火區傷害', () => {
  const game = workshopTrial('goblin_steamrider', 2, 14);
  for (let at = 0; at < 70_000; at += 50) {
    game.step(at);
    const saved = game.save();
    if (!saved.tree?.queue.some((task) => task.type === 'workshop' && task.job.kind === 'driftDash')
      || !saved.tree.zones?.some((zone) => zone.style === 'fire')) continue;
    game.boss.dead = true;
    for (let ms = at + 50; ms < at + 4500; ms += 50) expect(game.step(ms)[2]).toEqual([]);
    expect(game.controller.view(game.boss, at + 4500)).toBeUndefined();
    return;
  }
  throw new Error('找不到漂移與火區同時存在的時點。');
});

it.each(ids)('%s 的版本 14 與 15 保留相同的招式時序', (id) => {
  const published = workshopTrial(id, 396, 14, true);
  const latest = workshopTrial(id, 396, 15, true);
  for (let at = 0; at <= 55_000; at += 50) {
    expect(serialize(latest.step(at)), `t=${at}`).toBe(serialize(published.step(at)));
  }
});
