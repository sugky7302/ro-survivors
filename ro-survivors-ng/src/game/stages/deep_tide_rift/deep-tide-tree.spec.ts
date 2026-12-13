// @ts-expect-error 核心規格型別未載入 Node.js，測試使用 Node.js 的 SHA-256。
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';

import { DEFAULT_DIFFICULTY } from '../../difficulty/difficulty.catalog';
import type { BattleEvent } from '../../events/battle-event';
import type { BattleMapBounds } from '../../runtime/battle-input';
import { createRuntimeMonster, type RuntimeMonster } from '../../spawning/wave-spawner';
import { BossAttackController } from '../../bosses/controller';
import { bossDirectorSnapshotSchema } from '../../bosses/boss-tree-snapshot';

const stageId = 'deep_tide_rift';
const ids = ['tide_merman', 'tide_sentry', 'tide_spirit', 'deep_tide_lord'] as const;

/** 深潮首領與菁英的種子固定測試場地。 */
type TideId = (typeof ids)[number];

const bounds = { width: 3500, height: 3500, spawnX: 1600, spawnY: 1600 };

/** 用真實控制器推進首領，保留潮柱的身分、擊破與退場事件。 */
function tideBattle(
  id: TideId, seed: number, options: {
    readonly bounds?: BattleMapBounds;
    readonly stage?: string;
    readonly endless?: boolean;
    readonly breakPillars?: boolean;
  } = {},
) {
  const boss = createRuntimeMonster({
    defId: id, id: 83, x: 1600, y: 1600, elapsedSec: 0, difficulty: DEFAULT_DIFFICULTY,
    stageTier: 3, gemExpMult: 1, elite: id === 'tide_merman',
  })!;
  const control = new BossAttackController();
  control.reset(seed);
  const minions: RuntimeMonster[] = [];
  let nextId = 100;
  let now = 0;
  let target: { x: number; y: number } | undefined;
  let events: Array<BattleEvent | unknown[]> = [];
  const host = {
    get nowMs() { return now; },
    bounds: options.bounds ?? bounds, cadence: 1, gcdMultiplier: 1, allowSummons: true, endless: options.endless ?? false,
    fieldStageId: options.stage ?? stageId,
    target: () => target,
    emit: (event: BattleEvent) => { events.push(event); },
    hurt: (damage: number, _trueDamage?: boolean, _source?: RuntimeMonster, skillKey?: string) => {
      events.push(['hurt', damage, skillKey]);
    },
    spawn: () => false,
    spawnBellGuardian: () => undefined,
    geffen: {
      tier3: false, enemies: minions, maxPlayerHp: 30_000,
      /** 建立可被擊破和保存的潮柱，保留正常的實體識別碼。 */
      spawnMinion(defId: string, point: { x: number; y: number }) {
        const unit = createRuntimeMonster({ defId, id: nextId++, ...point, elapsedSec: now / 1000,
          difficulty: DEFAULT_DIFFICULTY, stageTier: 3, gemExpMult: 1, elite: false });
        if (unit) {
          minions.push(unit);
          events.push(['spawn', unit.id, defId, point.x, point.y]);
        }
        return unit ?? undefined;
      },
      /** 時限結束後將場上物件移出戰鬥。 */
      despawnMinion(unit: RuntimeMonster) {
        unit.dead = true;
        unit.hp = 0;
        events.push(['despawn', unit.id]);
      },
      forcePlayer: () => undefined,
      slowPlayer: () => undefined,
    },
  };
  return {
    boss, control, minions,
    nextId: () => nextId,
    /** 指定步進當下的目標，並記錄預警、位置及事件順序。 */
    step(at: number, distance = 120, fixedTarget?: { x: number; y: number }) {
      now = at;
      target = fixedTarget ?? { x: 1600 + distance, y: 1600 + Math.sin(at / 1700) * 112 };
      events = [];
      if (options.breakPillars) {
        for (const unit of minions) {
          if (unit.id % 2 === 0 && !unit.dead && now >= unit.bornAtSec * 1000 + 445) {
            unit.dead = true;
            unit.hp = 0;
            events.push(['break', unit.id]);
          }
        }
      }
      const hold = control.update(boss, host);
      return [at, events, [hold, boss.x, boss.y, boss.facingX, boss.facingY], control.view(boss, at)] as const;
    },
    /** 載入同局的首領、場上實體 ID 及待結算工作。 */
    resume(at: number, previous: { boss: RuntimeMonster; control: BossAttackController; minions: readonly RuntimeMonster[]; nextId(): number }): void {
      Object.assign(boss, previous.boss);
      nextId = previous.nextId();
      minions.push(...previous.minions.map((unit) => ({ ...unit })));
      const payload = JSON.parse(JSON.stringify({
        director: previous.control.captureTreeDirector(at), boss: previous.control.captureTree(previous.boss),
      }));
      control.restoreTreeDirector(bossDirectorSnapshotSchema.parse(payload.director));
      control.restoreTree(boss, payload.boss, at, host.fieldStageId);
    },
  };
}

/** 統一物件欄位順序，陣列保留實際事件順序。 */
function canonical(_key: string, value: unknown): unknown {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
  }
  return value;
}

/** 對逐幀事件和首領狀態計算 SHA-256。 */
function sha256(trace: readonly unknown[]): string {
  return createHash('sha256').update(trace.map((row) => JSON.stringify(row, canonical)).join('\n') + '\n').digest('hex');
}


it.each([
  ['tide_merman', 'charge-impact'],
  ['tide_merman', 'dash'],
  ['tide_spirit', 'ring'],
  ['deep_tide_lord', 'pillar-before-break'],
  ['deep_tide_lord', 'pillar-after-break'],
] as const)('%s 於 %s 中斷後保留同一事件序列', (id, checkpoint) => {
  const options = { breakPillars: true };
  const game = tideBattle(id, 396, options);
  const resumed = tideBattle(id, 396, options);
  let savedAt = 0;
  for (let at = 0; at <= 40_000; at += 25) {
    game.step(at, 130);
    const saved = game.control.captureTree(game.boss);
    if (!saved) continue;
    const match = checkpoint === 'dash' ? saved.motion && at > saved.motion.start
      : checkpoint === 'charge-impact' ? saved.queue.some((task) => task.type === 'impact' && !!task.dash)
      : checkpoint === 'ring' ? saved.queue.some((task) => task.type === 'impact' && task.area.kind === 'ring')
      : saved.queue.filter((task) => task.type === 'impact' && task.pillarId !== undefined).length ===
        (checkpoint === 'pillar-after-break' ? 1 : 2);
    if (!match) continue;
    savedAt = at;
    resumed.resume(at, game);
    break;
  }
  expect(savedAt).toBeGreaterThan(0);
  const uninterrupted = [];
  const continued = [];
  for (let at = savedAt + 25; at <= savedAt + 15_000; at += 25) {
    uninterrupted.push(game.step(at, 130));
    continued.push(resumed.step(at, 130));
  }
  const hash = sha256(uninterrupted);
  expect(sha256(continued)).toBe(hash);
  expect(hash, checkpoint).toMatch(/^[a-f0-9]{64}$/);
});

it('首領死亡會移除未到期的潮柱預警', () => {
  const game = tideBattle('deep_tide_lord', 396);
  let at = 0;
  for (; at < 45_000 && game.minions.length === 0; at += 25) game.step(at);
  expect(game.minions.length).toBe(2);
  game.boss.dead = true;
  expect(game.step(at)[3]).toBeUndefined();
  expect(game.control.captureTree(game.boss)).toBeUndefined();
  expect(game.step(at + 4000)[1]).toEqual([]);
});
