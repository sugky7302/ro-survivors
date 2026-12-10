// @ts-expect-error Angular 規格型別只載入 Vitest，測試使用 Node.js 的 SHA-256。
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';

import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import type { BattleEvent } from '../battle-state';
import { createRuntimeMonster, type RuntimeMonster } from '../spawning/wave-spawner';
import { BossAttackController } from './controller';
import { bossDirectorSnapshotSchema } from './boss-tree-snapshot';
import type { BossTreeSnapshot } from './boss-tree-snapshot';

const bosses = {
  eclipse: { rules: 4, attacks: 3, resume: ['jump', 'dash'] },
  vocal: { rules: 4, attacks: 3, resume: ['jump'] },
  mastering: { rules: 4, attacks: 6, resume: ['jump'] },
  angeling: { rules: 4, attacks: 3, resume: ['jump'] },
  hyegun: { rules: 6, attacks: 5, resume: ['jump'] },
  vagabond_wolf: { rules: 6, attacks: 5, resume: ['jump', 'dash', 'cone'] },
  baphomet: { rules: 6, attacks: 4, resume: ['dash'] },
  orc_hero: { rules: 6, attacks: 4, resume: ['jump', 'dash'] },
  king_dramoh: { rules: 8, attacks: 5, resume: ['dash', 'chargeWindup'] },
  deviace: { rules: 8, attacks: 3, resume: ['dash', 'repeatCharge'] },
  eddga: { rules: 8, attacks: 6, resume: ['chargeWindup', 'dashFire', 'fire', 'ember'] },
  penomena: { rules: 8, attacks: 4, resume: ['burrow', 'goldDrop'] },
  skeleton_general: { rules: 12, attacks: 5, resume: ['dash', 'aim'] },
  toad: { rules: 12, attacks: 4, resume: ['bubbleWindup', 'bubble', 'jump'] },
  tarou_bite: { rules: 12, attacks: 2, resume: ['repeatDust', 'dash'] },
  tarou_plague: { rules: 12, attacks: 2, resume: ['poison'] },
  tarou_burrow: { rules: 15, attacks: 3, resume: ['burrow'] },
  golden_thief_bug: { rules: 15, attacks: 6, resume: ['shell', 'board', 'burrow', 'dashColored'] },
  ghostring: { rules: 15, attacks: 4, resume: ['blink', 'native'] },
  deviling: { rules: 15, attacks: 4, resume: ['dashColored', 'native'] },
} as const;
/** 本批接受同種子與續玩驗收的首領。 */
type BossId = keyof typeof bosses;

/** 每步使用獨立目標。牆面情境測試落地重定位及衝鋒截斷。 */
function run(id: BossId, seed: number, rules: false | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15, walls = false, tower = false, allowFieldOnlyAttacks = true, pyramid = false) {
  const boss = createRuntimeMonster({
    defId: id, id: 94, x: 1600, y: 1600, elapsedSec: 0, difficulty: DEFAULT_DIFFICULTY,
    stageTier: 1, gemExpMult: 1, elite: false,
  })!;
  const controller = new BossAttackController();
  controller.reset(seed, rules);
  let nowMs = 0;
  let target: { x: number; y: number } | undefined;
  let output: (BattleEvent | unknown[])[] = [];
  const fieldStageId = pyramid ? 'pyramid' : undefined;
  const host = {
    get nowMs() { return nowMs; },
    bounds: {
      width: 3500, height: 3500, spawnX: 1600, spawnY: 1600,
      isWalkable: walls ? (x: number, y: number) => x < 1760 || x > 1820 || Math.abs(y - 1600) > 90 : undefined,
    },
    cadence: 1, gcdMultiplier: 1, allowSummons: !tower, endless: tower, allowFieldOnlyAttacks, fieldStageId,
    geffen: pyramid ? {
      tier3: !tower, maxPlayerHp: 20_000, enemies: [boss],
      spawnMinion: () => undefined, despawnMinion: () => undefined,
      forcePlayer: () => undefined, slowPlayer: () => undefined,
    } : undefined,
    target: () => target,
    emit: (event: BattleEvent) => { output.push(event); },
    hurt: (amount: number, _trueDamage?: boolean, _source?: RuntimeMonster, skillKey?: string) => {
      output.push([_trueDamage ? 'trueDamage' : 'hurt', amount, skillKey]);
    },
    spawn: (id: string, x: number, y: number) => { output.push(['summon', id, x, y]); return true; },
    spawnBellGuardian: () => undefined,
  };
  return {
    boss, controller,
    /** 推進時鐘並回傳同一幀的事件及位置。 */
    step(at: number) {
      nowMs = at;
      const offset = at % 8100;
      const distance = offset < 4100 ? 92 : offset < 6800 ? 350 : 705;
      target = at % 3500 < 3300 ? { x: 1600 + distance, y: 1600 + Math.sin(at / 712) * 42 } : undefined;
      output = [];
      const hold = controller.update(boss, host);
      return [output, [at, hold, boss.x, boss.y, boss.facingX, boss.facingY,
        ...(id === 'golden_thief_bug' ? [controller.guardReduction(boss, at)] : [])], controller.view(boss, at)] as const;
    },
    /** 經 JSON 編解碼接回指定時刻的首領與排程。 */
    resume(at: number, original: { boss: typeof boss; controller: BossAttackController }) {
      Object.assign(boss, original.boss);
      const snapshot = JSON.parse(JSON.stringify({
        director: original.controller.captureTreeDirector(at), boss: original.controller.captureTree(original.boss),
      }));
      controller.restoreTreeDirector(bossDirectorSnapshotSchema.parse(snapshot.director));
      controller.restoreTree(boss, snapshot.boss, at, fieldStageId);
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

const activeTasks = {
  aim: 'aim', bubble: 'bubble', repeatDust: 'dustCharge', blink: 'blinkLand', dashColored: 'dashColored',
  cone: 'coneWindup', repeatCharge: 'chargeWindup', dashFire: 'dashFire', ember: 'ember', goldDrop: 'goldDrop',
} as const;

/** 找到尚未驗證且正在進行的動作。 */
function activeScenario(state: BossTreeSnapshot, at: number, waiting: ReadonlySet<string>): string | undefined {
  const { motion, queue, burrow, zones } = state;
  if (motion && at > motion.start && at < motion.end && waiting.has(motion.kind)) return motion.kind;
  if (waiting.has('burrow') && burrow && at > burrow.start && at < burrow.start + burrow.sinkMs) return 'burrow';
  if (waiting.has('shell') && state.guard && state.guard.until > at) return 'shell';
  if (waiting.has('board') && queue.some((task) => task.type === 'goldDrop' && task.area.kind === 'line')) return 'board';
  if (waiting.has('native') && queue.some((task) => task.type === 'impact' && task.pyramidCue?.kind === 'native')) return 'native';
  if (waiting.has('fire') && zones?.length) return 'fire';
  if (waiting.has('poison') && zones?.some(({ style }) => style === 'poison')) return 'poison';
  if (waiting.has('bubbleWindup') && queue.some((task) => task.type === 'impact' && task.fx === 'bubbleSpray')) {
    return 'bubbleWindup';
  }
  if (waiting.has('chargeWindup') && queue.some((task) => task.type === 'impact' && task.fx === 'groundCharge')) {
    return 'chargeWindup';
  }
  for (const [kind, taskType] of Object.entries(activeTasks)) {
    if (waiting.has(kind) && queue.some((task) => task.type === taskType)) return kind;
  }
  return undefined;
}

for (const id of Object.keys(bosses) as BossId[]) {
  const { rules, attacks, resume } = bosses[id];
  const wave = rules === 4 ? 'wave396b' : rules === 6 ? 'wave396c' : rules === 8 ? 'wave396d' : rules === 12 ? 'wave396f' : 'wave396g';
  const pyramid = id === 'ghostring' || id === 'deviling';
  it(`${id} 八組同種子攻擊事件與移動狀態一致`, () => {
    const casts = new Set<string>();
    const aggregate = createHash('sha256');
    for (let seed = 1; seed <= 8; seed++) {
      const old = run(id, seed, false, seed % 2 === 0, false, true, pyramid);
      const tree = run(id, seed, rules, seed % 2 === 0, false, true, pyramid);
      const originalStep = tree.step;
      tree.step = (at) => {
        const frame = originalStep(at);
        for (const event of frame[0]) if (!Array.isArray(event) && event.type === 'boss_cast') casts.add(event.nameKey);
        return frame;
      };
      const dt = seed % 2 ? 25 : 1000 / 60;
      aggregate.update(checkTrace(old, tree, 0, Math.floor(55_000 / dt), dt));
    }
    expect(casts.size).toBe(attacks);
    console.info(`${wave} ${id} SHA-256 ${aggregate.digest('hex')}`);
  }, 30_000);

  it(`${id} 續玩接回位移與待命招式，死亡取消預警`, () => {
    const waiting = new Set<string>(resume);
    for (let seed = 1; seed <= 8 && waiting.size; seed++) {
      const source = run(id, seed, rules, true, false, true, pyramid);
      for (let at = 0; at < 20_000; at += 25) {
        source.step(at);
        const state = source.controller.captureTree(source.boss);
        const kind = state && activeScenario(state, at, waiting);
        if (!kind || !waiting.delete(kind)) continue;
        const restored = run(id, seed + 80, rules, true, false, true, pyramid);
        restored.resume(at, source);
        expect(restored.controller.view(restored.boss, at)).toEqual(source.controller.view(source.boss, at));
        expect(restored.controller.captureTree(restored.boss)?.queue.map((task) => task.skillKey))
          .toEqual(state?.queue.map((task) => task.skillKey));
        console.info(`${wave} ${id} ${kind} resume SHA-256 ${checkTrace(source, restored, at / 25 + 1, at / 25 + 400, 25)}`);
        const canceled = run(id, seed + 80, rules, true, false, true, pyramid);
        canceled.resume(at, source);
        canceled.boss.dead = true;
        canceled.controller.cancel(canceled.boss);
        expect(canceled.step(at + 25)[0]).toEqual([]);
        expect(canceled.controller.captureTree(canceled.boss)).toBeUndefined();
        break;
      }
    }
    expect([...waiting]).toEqual([]);
  });
}

it('已遷移的二十隻首領依場次版本啟用行為樹', () => {
  for (const id of Object.keys(bosses) as BossId[]) {
    for (const [version, tower] of [
      [false, false], [1, false], [2, false], [3, false], [4, false], [4, true], [5, false], [5, true], [6, false], [6, true], [7, false], [7, true], [8, false], [8, true],
      [9, false], [10, false], [11, false], [11, true], [12, false], [12, true], [13, false], [13, true], [14, false], [15, false], [15, true],
    ] as const) {
      const battle = run(id, 396, version, false, tower);
      battle.step(3000);
      expect(Boolean(battle.controller.captureTree(battle.boss)))
        .toBe(version !== false && version >= bosses[id].rules && !tower);
    }
  }
});

it('梅納海葵在禁用原野專屬招式時保留三項招式', () => {
  const casts = new Set<string>();
  for (let seed = 1; seed <= 4; seed++) {
    const old = run('penomena', seed, false, false, false, false);
    const tree = run('penomena', seed, 8, false, false, false);
    const step = tree.step;
    tree.step = (at) => {
      const frame = step(at);
      for (const event of frame[0]) if (!Array.isArray(event) && event.type === 'boss_cast') casts.add(event.nameKey);
      return frame;
    };
    checkTrace(old, tree, 0, 2000, 25);
  }
  expect([...casts].sort()).toEqual(['Brotes de Hydra', 'Marea venenosa', 'Tentáculos']);
}, 30_000);

it.each(['ghostring', 'deviling'] as const)('%s 在普通關卡沿用一般招式', (id) => {
  const old = run(id, 396, false);
  const tree = run(id, 396, 15);
  checkTrace(old, tree, 0, 2000, 25);
  expect(tree.controller.captureTree(tree.boss)?.readyAt).toHaveLength(3);
});
