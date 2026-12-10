// @ts-expect-error Angular 規格型別只載入 Vitest，測試使用 Node.js 的 SHA-256。
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';

import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import type { BattleEvent } from '../battle-state';
import { createRuntimeMonster, type RuntimeMonster } from '../spawning/wave-spawner';
import { BossAttackController } from './controller';
import { bossDirectorSnapshotSchema } from './boss-tree-snapshot';

const bosses = { dancing_dragon: 5, live_peach_tree: 6, wooden_golem: 6, rice_cake_boy: 4 } as const;
/** 本批接受同種子與續玩驗收的首領。 */
type BossId = keyof typeof bosses;

/** 每步使用獨立目標。牆面情境測試落地重定位及衝鋒截斷。 */
function run(id: BossId, seed: number, rules: boolean | 8 | 9, walls = false, tower = false) {
  const boss = createRuntimeMonster({
    defId: id, id: 94, x: 1600, y: 1600, elapsedSec: 0, difficulty: DEFAULT_DIFFICULTY,
    stageTier: 1, gemExpMult: 1, elite: false,
  })!;
  const partner = createRuntimeMonster({
    defId: id, id: 95, x: 1380, y: 1620, elapsedSec: 0, difficulty: DEFAULT_DIFFICULTY,
    stageTier: 1, gemExpMult: 1, elite: false,
  })!;
  const controller = new BossAttackController();
  controller.reset(seed, rules);
  let nowMs = 0;
  let target: { x: number; y: number } | undefined;
  let output: (BattleEvent | unknown[])[] = [];
  const host = {
    get nowMs() { return nowMs; },
    bounds: {
      width: 3500, height: 3500, spawnX: 1600, spawnY: 1600,
      isWalkable: walls ? (x: number, y: number) => x < 1760 || x > 1820 || Math.abs(y - 1600) > 90 : undefined,
    },
    cadence: 1, gcdMultiplier: 1, allowSummons: !tower, endless: tower,
    target: () => target,
    geffen: {
      tier3: false, enemies: [boss, partner], maxPlayerHp: 30_000,
      spawnMinion: () => undefined,
      despawnMinion: () => undefined,
      forcePlayer: () => undefined,
      slowPlayer: (factor: number, duration?: number) => { output.push(['slow', factor, duration]); },
    },
    emit: (event: BattleEvent) => { output.push(event); },
    hurt: (amount: number, _trueDamage?: boolean, _source?: RuntimeMonster, skillKey?: string) => {
      output.push(['hurt', amount, skillKey]);
    },
    spawn: (id: string, x: number, y: number) => { output.push(['summon', id, x, y]); return true; },
    spawnBellGuardian: () => undefined,
    pullPlayer: (point: { x: number; y: number }) => {
      output.push(['pull', point.x, point.y]);
      target = point;
    },
  };
  return {
    boss, partner, controller,
    /** 推進時鐘並回傳同一幀的事件及位置。 */
    step(at: number, fixedTarget?: { x: number; y: number }) {
      nowMs = at;
      const offset = at % 8100;
      const distance = offset < 4100 ? 92 : offset < 6800 ? 350 : 735;
      target = fixedTarget ?? (at % 3500 < 3300 ? { x: 1600 + distance, y: 1600 + Math.sin(at / 712) * 42 } : undefined);
      output = [];
      if (id === 'live_peach_tree' || id === 'wooden_golem') {
      boss.hp = boss.maxHp * (at < 20_000 ? 1 : 0.4);
    }
    const hold = controller.update(boss, host);
      return [output, [at, hold, boss.x, boss.y, boss.facingX, boss.facingY, boss.hp, boss.bossPhase], controller.view(boss, at)] as const;
    },
    /** 經 JSON 編解碼接回指定時刻的首領與排程。 */
    resume(at: number, original: { boss: typeof boss; partner: RuntimeMonster; controller: BossAttackController }) {
      Object.assign(boss, original.boss);
      Object.assign(partner, original.partner);
      const snapshot = JSON.parse(JSON.stringify({
        director: original.controller.captureTreeDirector(at), boss: original.controller.captureTree(original.boss),
      }));
      controller.restoreTreeDirector(bossDirectorSnapshotSchema.parse(snapshot.director));
      controller.restoreTree(boss, snapshot.boss, at);
    },
  };
}

/** 序列化時固定欄位順序並保留陣列順序。 */
function serialize(value: unknown): string {
  return JSON.stringify(value, (_key, entry: unknown) => {
    if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
      return Object.fromEntries(Object.entries(entry).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
    }
    return entry;
  });
}

/** 比較所有取樣步的狀態、事件及命中招式名稱。 */
function checkTrace(a: ReturnType<typeof run>, b: ReturnType<typeof run>, first: number, last: number, dt: number): string {
  const hashes = [createHash('sha256'), createHash('sha256')];
  for (let i = first; i <= last; i++) {
    const before = a.step(i * dt);
    const after = b.step(i * dt);
    const expected = serialize(before);
    const actual = serialize(after);
    if (actual !== expected) expect(after, `t=${i * dt}`).toEqual(before);
    hashes[0]!.update(expected).update('\n');
    hashes[1]!.update(actual).update('\n');
  }
  const hash = hashes[0]!.digest('hex');
  expect(hashes[1]!.digest('hex')).toBe(hash);
  return hash;
}



it.each(Object.keys(bosses) as BossId[])('%s 保留階段、位移、召喚與命中順序', (id) => {
  const casts = new Set<string>();
  const digest = createHash('sha256');
  for (let seed = 1; seed <= 8; seed++) {
    const legacy = run(id, seed, 8, seed % 2 === 0);
    const tree = run(id, seed, true, seed % 2 === 0);
    const originalStep = tree.step;
    tree.step = (at) => {
      const frame = originalStep(at);
      for (const event of frame[0]) if (!Array.isArray(event) && event.type === 'boss_cast') casts.add(event.nameKey);
      return frame;
    };
    digest.update(checkTrace(legacy, tree, 0, 2200, seed % 2 === 0 ? 25 : 37));
    expect(tree.controller.captureTree(tree.boss)).toBeDefined();
  }
  expect(casts.size).toBe(bosses[id]);
  console.info(id, digest.digest('hex'));
}, 30_000);

it.each([
  ['dancing_dragon', 'dash'],
  ['dancing_dragon', 'crackerGrid'],
  ['live_peach_tree', 'shelters'],
  ['live_peach_tree', 'fruit'],
  ['wooden_golem', 'guard'],
  ['wooden_golem', 'woodBurst'],
  ['rice_cake_boy', 'mochi'],
  ['rice_cake_boy', 'peer'],
] as const)('%s 在 %s 中斷後保留招式進度', (id, checkpoint) => {
  for (let seed = 1; seed <= 12; seed++) {
    const game = run(id, seed, true, seed % 2 === 0);
    for (let i = 0; i < 2200; i++) {
      const at = i * 25;
      const frame = game.step(at);
      const view = frame[2];
      const save = game.controller.captureTree(game.boss);
      if (!save) continue;
      const pending = checkpoint === 'dash' ? save.motion?.kind === 'dash' && at > save.motion.start
        : checkpoint === 'guard' ? (view?.bossGuardMs ?? 0) > 0
        : checkpoint === 'mochi' ? view?.bossZones?.some(({ style }) => style === 'mochi')
        : checkpoint === 'peer' ? !!save.festivalPeers?.length && save.queue.some((task) => task.type === 'impact' && task.cue?.kind === 'mochiPass')
        : checkpoint === 'woodBurst' ? save.queue.some((task) => task.type === 'festival' && task.job.kind === 'woodBurst')
        : save.queue.some((task) => task.type === 'impact' && (checkpoint === 'shelters' ? !!task.shelters
          : checkpoint === 'fruit' ? task.area.kind === 'circle' && task.area.radius === 100 && task.fx === 'peach'
          : task.fx === 'crackerGridLead'));
      if (!pending) continue;
      const continued = run(id, seed, true, seed % 2 === 0);
      continued.resume(at, game);
      expect(continued.controller.view(continued.boss, at)).toEqual(view);
      const hash = checkTrace(game, continued, i + 1, i + 350, 25);
      console.info(checkpoint, hash);
      return;
    }
  }
  throw new Error(`找不到 ${id} 的 ${checkpoint} 續玩時點。`);
}, 30_000);

it('節慶首領的塔樓與舊局使用原有招式範圍', () => {
  for (const id of Object.keys(bosses) as BossId[]) {
    const legacy = run(id, 396, 8, false, true);
    const latest = run(id, 396, true, false, true);
    checkTrace(legacy, latest, 0, 240, 25);
    expect(latest.controller.captureTree(latest.boss)).toBeUndefined();
  }
});
