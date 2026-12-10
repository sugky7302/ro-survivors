// @ts-expect-error Angular 規格型別只載入 Vitest，測試使用 Node.js 的 SHA-256。
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';

import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import type { BattleEvent } from '../battle-state';
import { createRuntimeMonster, type RuntimeMonster } from '../spawning/wave-spawner';
import { BossAttackController } from './controller';
import { bossDirectorSnapshotSchema } from './boss-tree-snapshot';

const bosses = { spring_rabbit: 3, bacsojin: 7, dark_snake_lord: 9, kraken: 7 } as const;
/** 本批接受同種子與續玩驗收的首領。 */
type BossId = keyof typeof bosses;

/** 每步使用獨立目標。牆面情境測試落地重定位及衝鋒截斷。 */
function run(id: BossId, seed: number, rules: boolean | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8, walls = false, tower = false) {
  const boss = createRuntimeMonster({
    defId: id, id: 94, x: 1600, y: 1600, elapsedSec: 0, difficulty: DEFAULT_DIFFICULTY,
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
    boss, controller,
    /** 推進時鐘並回傳同一幀的事件及位置。 */
    step(at: number, fixedTarget?: { x: number; y: number }) {
      nowMs = at;
      const offset = at % 8100;
      const distance = offset < 4100 ? 92 : offset < 6800 ? 350 : 705;
      target = fixedTarget ?? (at % 3500 < 3300 ? { x: 1600 + distance, y: 1600 + Math.sin(at / 712) * 42 } : undefined);
      output = [];
      if (id !== 'spring_rabbit') {
      boss.hp = boss.maxHp * (at < 12_000 ? 1 : at < 24_000 ? 0.6 : at < 36_000 ? 0.25 : 0.05);
    }
    const hold = controller.update(boss, host);
      return [output, [at, hold, boss.x, boss.y, boss.facingX, boss.facingY, boss.hp, boss.bossPhase], controller.view(boss, at)] as const;
    },
    /** 經 JSON 編解碼接回指定時刻的首領與排程。 */
    resume(at: number, original: { boss: typeof boss; controller: BossAttackController }) {
      Object.assign(boss, original.boss);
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


it('春兔使用行為樹，並能在連跳中恢復位移', () => {
  const game = run('spring_rabbit', 396, true, true);
  const continued = run('spring_rabbit', 396, true, true);
  for (let i = 0; i < 900; i++) {
    const at = i * 25;
    game.step(at);
    const motion = game.controller.captureTree(game.boss)?.motion;
    if (!motion || at <= motion.start || at >= motion.end) continue;
    continued.resume(at, game);
    expect(checkTrace(game, continued, i + 1, i + 300, 25)).toMatch(/^[a-f0-9]{64}$/);
    return;
  }
  throw new Error('春兔未保存連跳位移。');
});

/** 比較同一個種子的完整戰鬥軌跡，並記錄新版實際施放的招式。 */
function checkEncounterSeed(id: BossId, seed: number, casts: Set<string>): string {
  const walls = seed % 2 === 0;
  const legacy = run(id, seed, 6, walls);
  const tree = run(id, seed, true, walls);
  const originalStep = tree.step;
  tree.step = (at) => {
    const frame = originalStep(at);
    for (const event of frame[0]) if (!Array.isArray(event) && event.type === 'boss_cast') casts.add(event.nameKey);
    return frame;
  };
  const hash = checkTrace(legacy, tree, 0, 2050, walls ? 25 : 37);
  expect(tree.controller.captureTree(tree.boss)).toBeDefined();
  return hash;
}

it.each(['spring_rabbit', 'bacsojin', 'kraken'] as const)('%s 的階段、召喚及場地效果維持完全一致', (id) => {
  const casts = new Set<string>();
  const digest = createHash('sha256');
  for (let seed = 1; seed <= 8; seed++) digest.update(checkEncounterSeed(id, seed, casts));
  expect(casts.size).toBe(bosses[id]);
  console.info(id, digest.digest('hex'));
}, 30_000);

// 蛇王每個種子都能覆蓋九招。各自完成比對，可避免八組模擬共用一個測試時限。
it.each([1, 2, 3, 4, 5, 6, 7, 8])('dark_snake_lord 種子 %i 的階段、召喚及場地效果維持完全一致', (seed) => {
  const casts = new Set<string>();
  const hash = checkEncounterSeed('dark_snake_lord', seed, casts);
  expect(casts.size).toBe(bosses.dark_snake_lord);
  console.info(`dark_snake_lord-${seed}`, hash);
}, 30_000);

it.each([
  ['spring_rabbit', 'burrow'],
  ['bacsojin', 'rose_vortex'],
  ['kraken', 'ink'],
  ['dark_snake_lord', 'ink_sketch'],
  ['dark_snake_lord', 'ink_stroke'],
  ['dark_snake_lord', 'ink_frame'],
  ['dark_snake_lord', 'ink_seal'],
  ['dark_snake_lord', 'ink_water'],
  ['dark_snake_lord', 'ink_clean'],
] as const)('%s 於 %s 中斷後保留招式狀態', (id, checkpoint) => {
  for (let seed = 1; seed <= 12; seed++) {
    const game = run(id, seed, true, seed % 2 === 0);
    for (let i = 0; i < 2050; i++) {
      const at = i * 25;
      const frame = game.step(at);
      const view = frame[2];
      const occurs = checkpoint === 'burrow' ? view?.bossBurrowed :
        view?.bossZones?.some(({ style }) => style === checkpoint) ||
        view?.bossTraces?.some(({ style }) => style === checkpoint);
      if (!occurs) continue;
      const continued = run(id, seed, true, seed % 2 === 0);
      continued.resume(at, game);
      expect(continued.controller.view(continued.boss, at)).toEqual(view);
      const hash = checkTrace(game, continued, i + 1, i + 350, 25);
      console.info(checkpoint, hash);
      return;
    }
  }
  throw new Error(`無法找到 ${id} 的 ${checkpoint} 續玩時點。`);
}, 30_000);

it('塔樓與舊版場次保留原本的首領控制器', () => {
  for (const id of Object.keys(bosses) as BossId[]) {
    const old = run(id, 396, false, false, true);
    const tree = run(id, 396, true, false, true);
    checkTrace(old, tree, 0, 240, 25);
    expect(tree.controller.captureTree(tree.boss)).toBeUndefined();
    for (const version of [1, 2, 3, 4, 5, 6] as const) {
      const oldField = run(id, 396, version);
      oldField.step(3000);
      expect(oldField.controller.captureTree(oldField.boss)).toBeUndefined();
    }
  }
});

it('第 396l 批在規則 7 與 8 使用相同的場地招式', () => {
  for (const id of Object.keys(bosses) as BossId[]) {
    const published = run(id, 396, 7, true);
    const current = run(id, 396, 8, true);
    checkTrace(published, current, 0, 2000, 25);
    expect(published.controller.captureTree(published.boss)).toBeDefined();
  }
}, 30_000);

it('觸手先命中其中一列時，之前擷取的快照仍保留原始傷害狀態', () => {
  const game = run('kraken', 396, true);
  for (let at = 0; at < 40_000; at += 25) {
    game.step(at);
    const saved = game.controller.captureTree(game.boss);
    const strike = saved?.queue.find((task) => task.type === 'impact' && task.oncePerHandle);
    if (!strike || strike.type !== 'impact') continue;
    const before = serialize(saved);
    const row = game.step(strike.at, strike.area);
    expect(row[0].filter((event) => Array.isArray(event) && event[0] === 'hurt')).toHaveLength(1);
    expect(game.controller.captureTree(game.boss)?.queue.some((task) => task.type === 'impact' && task.skipDamage)).toBe(true);
    expect(serialize(saved)).toBe(before);
    return;
  }
  throw new Error('未找到觸手的列陣預警。');
});
