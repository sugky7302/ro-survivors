// @ts-expect-error 核心規格型別未載入 Node.js，測試使用 Node.js 的 SHA-256。
import { createHash } from 'node:crypto';
import { expect, it, vi } from 'vitest';

import * as catalog from '../../monsters/boss-trees.catalog';
import schema from '../../monsters/boss-trees.schema';
import { DEFAULT_DIFFICULTY } from '../../difficulty/difficulty.catalog';
import type { BattleEvent } from '../../events/battle-event';
import { createRuntimeMonster, type RuntimeMonster } from '../../spawning/wave-spawner';
import { BossAttackController } from '../../bosses/controller';
import { bossDirectorSnapshotSchema } from '../../bosses/boss-tree-snapshot';

const bosses = { dancing_dragon: 5, live_peach_tree: 6, wooden_golem: 6, rice_cake_boy: 4 } as const;
/** 本批接受同種子與續玩驗收的首領。 */
type BossId = keyof typeof bosses;

/** 每步使用獨立目標。牆面情境測試落地重定位及衝鋒截斷。 */
function run(id: BossId | 'spring_rabbit', seed: number, walls = false, tower = false) {
  const boss = createRuntimeMonster({
    defId: id, id: 94, x: 1600, y: 1600, elapsedSec: 0, difficulty: DEFAULT_DIFFICULTY,
    stageTier: 1, gemExpMult: 1, elite: false,
  })!;
  const partner = createRuntimeMonster({
    defId: id, id: 95, x: 1380, y: 1620, elapsedSec: 0, difficulty: DEFAULT_DIFFICULTY,
    stageTier: 1, gemExpMult: 1, elite: false,
  })!;
  const controller = new BossAttackController();
  controller.reset(seed);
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
    const game = run(id, seed, seed % 2 === 0);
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
      const continued = run(id, seed, seed % 2 === 0);
      continued.resume(at, game);
      expect(continued.controller.view(continued.boss, at)).toEqual(view);
      const hash = checkTrace(game, continued, i + 1, i + 350, 25);
      expect(hash, checkpoint).toMatch(/^[a-f0-9]{64}$/);
      return;
    }
  }
  throw new Error(`找不到 ${id} 的 ${checkpoint} 續玩時點。`);
}, 30_000);

const sticky = { id: 'sticky', type: 'StickyVolley', count: 2, intervalMs: 225,
  shot: { minDistance: 12, spread: 5, radius: 38, windupMs: 750, multiplier: 1.3,
    projectileRadius: 10, height: 33, spin: 0.2 } };
const relay = { id: 'relay', type: 'RelayVolley', count: 2, intervalMs: 315,
  shot: { fallbackScale: 2, minLength: 120, width: 42, windupMs: 600, multiplier: 2,
    projectileRadius: 16, height: 90, spin: 0.1 } };
const rain = { id: 'rain', type: 'TrackingRain', style: 'wood', count: 2, intervalMs: 210, spread: 0,
  impact: { radius: 52, windupMs: 510, multiplier: 2 } };

/** 用同組搭檔驗證接力與散射可以重疊，並保留其他首領使用的追蹤落點。 */
function combinedTree(children: unknown[]) {
  return { $schema: './boss-trees.schema.json', $source: '節慶動作組合', schemaVersion: 1,
    trees: [{ monsterId: 'spring_rabbit', revision: 1, attacks: [
      { id: 'combo', nameKey: 'test', cooldownMs: 15000, range: 2000, lockMs: 0,
        root: { id: 'combo.effect', type: 'Sequence', children } },
    ], root: { id: 'cast', type: 'Action', kind: 'Cast', attack: 'combo', join: 'finished' } }],
  };
}

it('自訂追蹤半徑、接力寬度和散射次數可續玩。同一次施放保留最後一段需要的搭檔與亂數', () => {
  const tree = schema.parse(combinedTree([rain, sticky, relay,
    { ...sticky, id: 'singleSticky', count: 1 }, { ...relay, id: 'singleRelay', count: 1 }])).trees[0]!;
  const lookup = vi.spyOn(catalog, 'bossTreeDefinition').mockReturnValue(tree);
  try {
    const original = run('spring_rabbit', 51);
    original.step(3000);
    const resumed = run('spring_rabbit', 51);
    resumed.resume(3000, original);
    /** 檢查續玩後仍由目前施放持有的資源。 */
    const snapshot = () => resumed.controller.captureTree(resumed.boss)!;
    expect(snapshot().festivalPeers).toHaveLength(1);
    expect(snapshot().randomByHandle).toHaveLength(1);
    const target = { x: 1600, y: 1710 };
    expect(resumed.step(3225, target)).toEqual(original.step(3225, target));
    expect(snapshot().randomByHandle).toBeUndefined();
    expect(snapshot().festivalPeers).toHaveLength(1);
    expect(snapshot().queue).toContainEqual(expect.objectContaining({
      type: 'impact', at: 3720, area: { kind: 'circle', ...target, radius: 52 }, multiplier: 2,
    }));
    expect(resumed.step(3315, target)).toEqual(original.step(3315, target));
    expect(snapshot().festivalPeers).toBeUndefined();
    expect(snapshot().queue).toContainEqual(expect.objectContaining({
      type: 'impact', at: 3915, area: expect.objectContaining({ kind: 'line', width: 42 }),
    }));
    checkTrace(original, resumed, 134, 370, 25);
  } finally {
    lookup.mockRestore();
  }
});

it('拒絕舊節慶腳本、無效圖樣與展開後超量的工作', () => {
  expect(schema.safeParse(combinedTree([rain, sticky, relay])).success).toBe(true);
  for (const node of [
    { id: 'old', type: 'FestivalEncounter', script: 'mochiPass' },
    { ...rain, impact: { ...rain.impact, radius: 0 } },
    { ...relay, shot: { ...relay.shot, width: -1 } },
    { id: 'shelter', type: 'ShelteredCircle', count: 5, nearTarget: 40, targetSpread: 10, nearSource: 110,
      sourceSpread: 120, radius: 420, windupMs: 2500, multiplier: 2 },
    { id: 'ring', type: 'AlternatingRings', count: 3, intervalMs: 320, innerRadius: 50, radius: 50,
      windupMs: 320, multiplier: 2 },
    { id: 'grid', type: 'Repeat', count: 32, child: { id: 'blades', type: 'RadialLines', count: 16, waves: 16,
      intervalMs: 1200, laneGapMs: 100, length: 240, width: 30, windupMs: 120, multiplier: 1, phaseStep: 0.4 } },
  ]) expect(schema.safeParse(combinedTree([node])).success).toBe(false);
});
