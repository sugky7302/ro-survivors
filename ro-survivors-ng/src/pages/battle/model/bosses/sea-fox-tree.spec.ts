// @ts-expect-error Angular 規格型別只載入 Vitest，測試使用 Node.js 的 SHA-256。
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';

import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import type { BattleEvent } from '../battle-state';
import { createRuntimeMonster, type RuntimeMonster } from '../spawning/wave-spawner';
import { BossAttackController } from './controller';
import { bossDirectorSnapshotSchema } from './boss-tree-snapshot';

type BossId = 'drake' | 'cat_o_nine_tail';

const bounds = { width: 3500, height: 3500, spawnX: 1600, spawnY: 1600 };

/** 用可控時鐘執行同一首領。每個模擬步提供獨立的玩家座標。 */
function battle(id: BossId, seed: number, rules: false | 1 | 2 | 3, tower = false) {
  const boss = createRuntimeMonster({
    defId: id, id: 83, x: 1600, y: 1600, elapsedSec: 0, difficulty: DEFAULT_DIFFICULTY,
    stageTier: 1, gemExpMult: 1, elite: false,
  })!;
  const control = new BossAttackController();
  control.reset(seed, rules);
  let nowMs = 0;
  let target: { x: number; y: number } | undefined;
  let hp = 100_000;
  let events: Array<BattleEvent | unknown[]> = [];
  const damageSources: Array<[number, string | undefined]> = [];
  const host = {
    get nowMs() { return nowMs; },
    bounds, cadence: 1, gcdMultiplier: tower ? 0.7 : 1, allowSummons: !tower, endless: tower,
    target: () => target,
    emit: (event: BattleEvent) => { events.push(event); },
    hurt: (damage: number, _trueDamage?: boolean, _source?: RuntimeMonster, skillKey?: string) => {
      hp -= damage;
      events.push(['hurt', damage, hp]);
      damageSources.push([nowMs, skillKey]);
    },
    spawn: (minion: string, x: number, y: number) => { events.push(['spawn', minion, x, y]); return true; },
    spawnBellGuardian: () => undefined,
  };
  return {
    boss, control, damageSources,
    hp: () => hp,
    /** 推進一個步長並輸出有序事件與可觀察狀態。 */
    step(at: number, distance = 120): readonly [number, readonly (BattleEvent | unknown[])[], unknown, unknown] {
      nowMs = at;
      target = at % 3000 < 2800 ? { x: 1600 + distance, y: 1600 + Math.sin(at / 2900) * 55 } : undefined;
      events = [];
      const hold = control.update(boss, host);
      return [at, events, [hold, boss.x, boss.y, boss.facingX, boss.facingY, hp], control.view(boss, at)];
    },
    /** 在新的控制器還原首領、亂數與登記中的工作。 */
    resume(at: number, before: { boss: RuntimeMonster; control: BossAttackController; hp(): number }): void {
      Object.assign(boss, before.boss);
      hp = before.hp();
      const state = JSON.parse(JSON.stringify({
        director: before.control.captureTreeDirector(at), boss: before.control.captureTree(before.boss),
      }));
      control.restoreTreeDirector(bossDirectorSnapshotSchema.parse(state.director));
      control.restoreTree(boss, state.boss, at);
    },
  };
}

/** 統一物件欄位順序，陣列中的事件仍按原登記次序。 */
function order(_key: string, value: unknown): unknown {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
  }
  return value;
}

/** 保留每步的時間和事件序號，輸出 SHA-256。 */
function digest(trace: readonly unknown[]): string {
  return createHash('sha256').update(trace.map((entry) => JSON.stringify(entry, order)).join('\n') + '\n').digest('hex');
}

/** 在雜湊有差異時定位第一步，方便比對機制。 */
function matchTrace(before: readonly unknown[], after: readonly unknown[], context: string): string {
  const a = digest(before);
  const b = digest(after);
  if (a !== b) {
    const index = before.findIndex((frame, i) => JSON.stringify(frame, order) !== JSON.stringify(after[i], order));
    expect(after[index], `${context} frame=${index}`).toEqual(before[index]);
  }
  expect(b).toBe(a);
  return b;
}

for (const id of ['drake', 'cat_o_nine_tail'] as const) {
  it(`${id} 12 組同種子招式、召喚、預警及命中事件 SHA-256 與舊控制器一致`, () => {
    const cases = [];
    const casts = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const reference = battle(id, seed, false);
      const tree = battle(id, seed, 3);
      const before = [];
      const after = [];
      const dt = seed % 2 ? 25 : 1000 / 60;
      for (let frame = 0; frame <= Math.floor(55_000 / dt); frame++) {
        const at = frame * dt;
        const position = at % 9000;
        const distance = position < 4600 ? 80 : position < 8000 ? 490 : 760;
        before.push(reference.step(at, distance));
        const row = tree.step(at, distance);
        after.push(row);
        for (const e of row[1]) if (!Array.isArray(e) && e.type === 'boss_cast') casts.add(e.nameKey);
      }
      cases.push([seed, matchTrace(before, after, id + '/seed=' + seed)]);
      expect(tree.damageSources).toEqual(reference.damageSources);
    }
    expect(casts.size).toBe(id === 'drake' ? 4 : 5);
    console.info(`wave396a ${id} SHA-256 ${digest(cases)}`);
  }, 30_000);

  it(`${id} 存讀排程後保留同一段事件，死亡時取消尚未結算的工作`, () => {
    const accepted = new Set<string>();
    for (let seed = 1; seed <= 12 && accepted.size < (id === 'drake' ? 1 : 2); seed++) {
      const original = battle(id, seed, 3);
      for (let at = 0; at <= 19_000; at += 25) {
        original.step(at, 110);
        const saved = original.control.captureTree(original.boss);
        const type = id === 'drake'
          ? saved?.queue.some((work) => work.type === 'warn' && work.area.kind === 'ring') &&
            saved.queue.some((work) => work.type === 'impact' && work.area.kind === 'ring') ? 'ring-wave' : null
          : saved?.queue.some(({ type }) => type === 'blazeWindup') ? 'claws'
            : saved?.zones?.length && saved.queue.some(({ type }) => type === 'zoneHit') ? 'fire' : null;
        if (!type || accepted.has(type)) continue;
        const restored = battle(id, seed + 100, 3);
        restored.resume(at, original);
        expect(restored.control.captureTree(restored.boss)?.queue.map((task) => task.skillKey))
          .toEqual(saved?.queue.map((task) => task.skillKey));
        const previousDamage = original.damageSources.length;
        const before = [];
        const after = [];
        for (let next = at + 25; next <= at + 12_000; next += 25) {
          before.push(original.step(next, 210));
          after.push(restored.step(next, 210));
        }
        console.info(`wave396a ${type} resume SHA-256 ${matchTrace(before, after, type)}`);
        expect(restored.damageSources).toEqual(original.damageSources.slice(previousDamage));
        original.boss.dead = true;
        original.control.cancel(original.boss);
        for (let next = at + 12_025; next < at + 24_000; next += 25) {
          expect(original.step(next)[1]).toEqual([]);
        }
        accepted.add(type);
        break;
      }
    }
    expect(accepted).toEqual(id === 'drake' ? new Set(['ring-wave']) : new Set(['claws', 'fire']));
  });
}

it('海盜之王與九尾狐只在版本 3 新局使用行為樹，塔樓使用舊控制器', () => {
  for (const id of ['drake', 'cat_o_nine_tail'] as const) {
    for (const [version, tower] of [[false, false], [1, false], [2, false], [3, false], [3, true]] as const) {
      const run = battle(id, 396, version, tower);
      run.step(3000);
      expect(Boolean(run.control.captureTree(run.boss))).toBe(version === 3 && !tower);
    }
  }
});
