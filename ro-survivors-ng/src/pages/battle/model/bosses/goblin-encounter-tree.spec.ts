// @ts-expect-error Angular 規格型別只載入 Vitest，測試使用 Node.js 的 SHA-256。
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';

import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import type { BattleEvent } from '../battle-state';
import { createRuntimeMonster, type RuntimeMonster } from '../spawning/wave-spawner';
import { bossDirectorSnapshotSchema } from './boss-tree-snapshot';
import { BossAttackController } from './controller';

const ids = ['goblin_leader', 'goblin_king', 'goblin_king_t'] as const;

/** 哥布林首領在普通關卡及王座的登記識別碼。 */
type GoblinId = (typeof ids)[number];

/** 推進哥布林場地。保持原有時鐘、旋刃、投擲、拉扯及實際命中。 */
function goblinTrial(id: GoblinId, seed: number, rules: 12 | 13 | 15, tier3 = false, tower = false) {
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

it.each(ids)('%s 在固定種子下保留全部招式事件', (id) => {
  for (const tier3 of [false, true]) {
    const digest = createHash('sha256');
    const casts = new Set<string>();
    const stop = id === 'goblin_king_t' ? 675_000 : 76_000;
    for (let seed = 1; seed <= (id === 'goblin_king_t' ? 4 : 8); seed++) {
      const old = goblinTrial(id, seed, 12, tier3);
      const candidate = goblinTrial(id, seed, 13, tier3);
      const step = seed % 2 === 0 ? 50 : 37;
      for (let at = 0; at <= stop; at += step) {
        const before = old.step(at);
        const after = candidate.step(at);
        const serialized = serialize(after);
        if (serialized !== serialize(before)) expect(after, `seed=${seed} tier3=${tier3} at=${at}`).toEqual(before);
        for (const event of after[2]) if (!Array.isArray(event) && event.type === 'boss_cast') casts.add(event.nameKey);
        digest.update(serialized).update('\n');
      }
      expect(candidate.controller.hasTree(candidate.boss)).toBe(true);
    }
    expect(casts.size).toBe((id === 'goblin_king_t' ? 12 : id === 'goblin_leader' ? 5 : 6) + (tier3 ? 1 : 0));
    console.info(id + '-' + tier3, digest.digest('hex'));
  }
}, 35_000);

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
    const game = goblinTrial(id, seed, 13, true);
    for (let at = 0; at <= stop; at += 50) {
      const row = game.step(at);
      const saved = game.save();
      const occurs = checkpoint === 'landing' || checkpoint === 'retreat'
        ? saved.throne?.mode === checkpoint
        : saved.tree?.queue.some((task) => task.type === 'goblin' && (task.job.kind === checkpoint ||
          (checkpoint === 'landedSpear' && task.job.kind === 'spearFlight' && task.job.elapsed > 760 && task.job.elapsed < 2600)));
      if (!occurs) continue;
      const continued = goblinTrial(id, seed, 13, true);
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
      console.info(checkpoint, digest.digest('hex'));
      return;
    }
  }
  throw new Error(`找不到 ${id} 的 ${checkpoint} 存檔時點。`);
}, 30_000);

it('塔樓保留原來的哥布林招式路徑', () => {
  for (const id of ids) {
    const old = goblinTrial(id, 5, 12, true, true);
    const current = goblinTrial(id, 5, 13, true, true);
    for (let at = 0; at <= 12_000; at += 75) expect(current.step(at)).toEqual(old.step(at));
    expect(current.controller.hasTree(current.boss)).toBe(false);
  }
});

it('旋轉電臂往後推進時，已擷取的快照保留當時的計時', () => {
  const game = goblinTrial('goblin_king', 396, 13);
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

it.each(ids)('%s 的版本 13 與 15 保留相同的哥布林事件', (id) => {
  const published = goblinTrial(id, 396, 13, true);
  const latest = goblinTrial(id, 396, 15, true);
  const end = id === 'goblin_king_t' ? 650_000 : 75_000;
  for (let at = 0; at <= end; at += 75) {
    expect(serialize(latest.step(at)), `t=${at}`).toBe(serialize(published.step(at)));
  }
});
