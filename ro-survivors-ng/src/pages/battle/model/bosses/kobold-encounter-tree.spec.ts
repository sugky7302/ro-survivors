// @ts-expect-error Angular 規格型別只載入 Vitest，測試使用 Node.js 的 SHA-256。
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';

import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import type { BattleEvent } from '../battle-state';
import { createRuntimeMonster, type RuntimeMonster } from '../spawning/wave-spawner';
import { BossAttackController } from './controller';
import { bossDirectorSnapshotSchema } from './boss-tree-snapshot';

const ids = ['kobold_axe', 'kobold_hammer', 'kobold_mace', 'kobold_leader'] as const;
const bounds = { width: 5200, height: 5200, spawnX: 2600, spawnY: 2600 };

/** 建立完整的犬妖小隊，實際推進彼此的陣形與領袖腳本。 */
function makeKoboldTrial(seed: number, rules: boolean | 9 | 10 | 11, tier3: boolean) {
  const controller = new BossAttackController();
  controller.reset(seed, rules);
  const units = ids.map((defId, index) => createRuntimeMonster({
    defId, id: index + 1, x: 2600 - 50 * index, y: 2600 + 150 * index, elapsedSec: 0,
    difficulty: DEFAULT_DIFFICULTY, stageTier: tier3 ? 3 : 1, gemExpMult: 1, elite: false,
  })!);
  const monsters = [...units];
  let nowMs = 0;
  let next = 100;
  let target: { x: number; y: number } | undefined;
  let trace: Array<BattleEvent | unknown[]> = [];
  const host = {
    get nowMs() { return nowMs; },
    bounds, cadence: 1, gcdMultiplier: 1, allowSummons: true, endless: false,
    target: () => target,
    emit: (event: BattleEvent) => { trace.push(event); },
    hurt: (amount: number, trueDamage?: boolean, source?: RuntimeMonster, skill?: string) => {
      trace.push(['hurt', amount, trueDamage, source?.id, skill]);
    },
    spawn: (defId: string, x: number, y: number) => { trace.push(['spawn', defId, x, y]); return true; },
    spawnBellGuardian: () => undefined,
    geffen: {
      enemies: monsters, tier3, maxPlayerHp: 25_000,
      enemyById: (id: number) => monsters.find((unit) => unit.id === id),
      /** 建立領袖可控制的跑者及旗幟，保留穩定識別碼。 */
      spawnMinion(defId: string, point: { x: number; y: number }) {
        const monster = createRuntimeMonster({ defId, id: next++, ...point, elapsedSec: nowMs / 1000,
          difficulty: DEFAULT_DIFFICULTY, stageTier: 3, gemExpMult: 1, elite: false }) ?? undefined;
        if (monster) { monsters.push(monster); trace.push(['minion', monster.id, defId, point.x, point.y]); }
        return monster;
      },
      /** 跑者到達及旗幟被拆除時，保留供事件驗證的身分。 */
      despawnMinion(unit: { hp: number; dead: boolean }) {
        unit.dead = true;
        unit.hp = 0;
      },
      forcePlayer: (point: { x: number; y: number }) => { target = point; trace.push(['force', point.x, point.y]); },
      slowPlayer: (factor: number, ms?: number) => { trace.push(['slow', factor, ms]); },
    },
  };
  return {
    units, controller,
    /** 保存編解碼所需的世界資料、行為樹與遭遇參照。 */
    snapshot() {
      return {
        nowMs, next, world: monsters.map((unit) => ({ ...unit, statuses: { ...unit.statuses } })),
        director: JSON.parse(JSON.stringify(controller.captureTreeDirector(nowMs))) as unknown,
        trees: JSON.parse(JSON.stringify(units.map((unit) => controller.captureTree(unit)))) as unknown[],
        encounter: JSON.parse(JSON.stringify(controller.snapshotGeffen(units[3]!) ?? null)) as unknown,
      };
    },
    /** 先恢復實體，再還原所有工作與旗幟、跑者的識別碼。 */
    resume(saved: { nowMs: number; next: number; world: RuntimeMonster[]; director: unknown; trees: unknown[]; encounter: unknown }) {
      nowMs = saved.nowMs;
      next = saved.next;
      for (const [index, unit] of units.entries()) Object.assign(unit, saved.world[index]);
      monsters.push(...saved.world.slice(units.length));
      controller.restoreTreeDirector(bossDirectorSnapshotSchema.parse(saved.director));
      for (const [index, unit] of units.entries()) controller.restoreTree(unit, saved.trees[index], nowMs);
      controller.resumeGeffen(units[3]!, saved.encounter, nowMs, host.geffen.spawnMinion, host.geffen.enemyById);
    },
    /** 推進同一個時鐘中的四隻犬妖，記錄每隻的位移與共用場地變更。 */
    step(at: number) {
      nowMs = at;
      trace = [];
      const distance = at % 6500 < 3000 ? 120 : at % 6500 < 5700 ? 360 : 550;
      target = at % 11100 < 10900 ? { x: 2600 + distance, y: 2600 + Math.sin(at / 1310) * 300 } : undefined;
      const head = units[3]!;
      if (at > 17_000 && at % 350 > 40) head.hp = Math.min(head.hp, head.maxHp * (at < 34_000 ? 0.55 : 0.25));
      if (at % 1000 === 0) {
        const mace = units[2]!;
        mace.hp -= 30;
        controller.reactToDamage(mace, at);
      }
      const holds = units.map((unit) => controller.update(unit, host));
      return [at, trace, holds, monsters.map((unit) => [unit.id, unit.x, unit.y, unit.hp, unit.damage,
        unit.facingX, unit.facingY, controller.view(unit, at)])] as const;
    },
  };
}

/** 固定資料屬性的順序，保留事件與警示登記的實際先後。 */
function serialize(value: unknown): string {
  return JSON.stringify(value, (_key, entry: unknown) => {
    if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
      return Object.fromEntries(Object.entries(entry).sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0));
    }
    return entry;
  });
}

it.each([false, true])('犬妖小隊維持共用選招、隊形與領袖時序，第三階加招 %s', (tier3) => {
  const aggregate = createHash('sha256');
  for (let seed = 1; seed <= 8; seed++) {
    const old = makeKoboldTrial(seed, 9, tier3);
    const candidate = makeKoboldTrial(seed, true, tier3);
    const dt = seed % 2 === 0 ? 25 : 37;
    for (let at = 0; at <= 55_000; at += dt) {
      const expected = old.step(at);
      const actual = candidate.step(at);
      const row = serialize(actual);
      if (row !== serialize(expected)) expect(actual, `seed=${seed}, at=${at}`).toEqual(expected);
      aggregate.update(row).update('\n');
    }
    expect(candidate.units.map((unit) => candidate.controller.hasTree(unit))).toEqual([true, true, true, true]);
  }
  console.info(tier3, aggregate.digest('hex'));
}, 30_000);

it.each(['formation', 'guard', 'blades', 'rally', 'duel', 'banner', 'trueDamage'] as const)(
  '犬妖於 %s 中斷後保存待結算的戰鬥狀態', (checkpoint) => {
    for (let seed = 1; seed <= 12; seed++) {
      const tier3 = checkpoint === 'trueDamage';
      const game = makeKoboldTrial(seed, true, tier3);
      for (let at = 0; at <= 54_000; at += 25) {
        game.step(at);
        const [axe, , mace, chief] = game.units;
        const runtime = game.controller.captureTree(chief!);
        const encounter = game.controller.snapshotGeffen(chief!);
        const condition = checkpoint === 'formation' ? !!game.controller.captureTree(axe!)?.formation
          : checkpoint === 'guard' ? (game.controller.view(mace!, at)?.bossGuardMs ?? 0) > 0
          : checkpoint === 'blades' ? !!runtime?.blades?.length
          : checkpoint === 'rally' ? !!encounter?.rally?.runners.length
          : checkpoint === 'duel' ? !!encounter?.duel
          : checkpoint === 'banner' ? !!encounter?.banner
          : game.units.some((unit) => {
            const saved = game.controller.captureTree(unit);
            return !!saved?.trueDamageReadyAt && saved.trueDamageReadyAt > at;
          });
        if (!condition) continue;
        const continued = makeKoboldTrial(seed + 190, true, tier3);
        continued.resume(game.snapshot());
        const digest = createHash('sha256');
        for (let ms = at + 25; ms <= at + 6750; ms += 25) {
          const expected = game.step(ms);
          const actual = continued.step(ms);
          const serialized = serialize(actual);
          if (serialized !== serialize(expected)) expect(actual, `${checkpoint}, at=${ms}`).toEqual(expected);
          digest.update(serialized).update('\n');
        }
        console.info(checkpoint, digest.digest('hex'));
        return;
      }
    }
    throw new Error(`找不到 ${checkpoint} 續玩時點。`);
  }, 30_000,
);

it.each([false, true])('犬妖小隊的版本 10 與 11 時序相符，第三階加招 %s', (tier3) => {
  const published = makeKoboldTrial(396, 10, tier3);
  const latest = makeKoboldTrial(396, 11, tier3);
  for (let at = 0; at <= 52_000; at += 25) {
    expect(serialize(latest.step(at)), `t=${at}`).toBe(serialize(published.step(at)));
  }
});
