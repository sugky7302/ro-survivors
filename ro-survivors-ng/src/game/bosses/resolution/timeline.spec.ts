import { expect, it, vi } from 'vitest';
import { ActionEvent } from '@engine';
import { DEFAULT_DIFFICULTY } from '../../difficulty/difficulty.catalog';
import * as catalog from '../../monsters/boss-trees.catalog';
import schema, { type BossTimelineStep } from '../../monsters/boss-trees.schema';
import { createRuntimeMonster } from '../../spawning/wave-spawner';
import type { BossAttackHost } from '../boss-state';
import { bossTreeSnapshotSchema } from '../boss-tree-snapshot';
import { BossAttackController } from '../controller';

const strike = { type: 'Telegraph', radius: 50, multiplier: 1, windupMs: 100 } as const;
const steps: BossTimelineStep[] = [
  { id: 'pause', type: 'Wait', durationMs: 50 },
  { id: 'strike', ...strike, after: { nodeId: 'pause', signal: 'OnExpire' } },
  { id: 'always', ...strike, radius: 51, after: { nodeId: 'strike', signal: 'OnResolve' } },
  { id: 'hit', ...strike, radius: 52, after: { nodeId: 'strike', signal: 'OnHit' } },
  { id: 'kill', ...strike, radius: 53, after: { nodeId: 'strike', signal: 'OnKill' } },
];

/** 以資料契約載入一個測試招式。低血量分支可在等待或預警中搶占。 */
function definition(monsterId: string, actions = steps) {
  return {
    $schema: './boss-trees.schema.json', $source: '接續測試', schemaVersion: 1,
    trees: [{
      monsterId, revision: 1, attacks: [{
        id: 'test', nameKey: 'test', cooldownMs: 0, range: 2000, lockMs: 0,
        root: { id: 'test.v1', type: 'Timeline', steps: actions },
      }],
      root: { id: 'choose', type: 'Selector', policy: 'priority', children: [
        { id: 'stop', type: 'Sequence', children: [
          { id: 'low', type: 'Condition', kind: 'HpRatio', op: 'lte', value: 0.1 },
          { id: 'rest', type: 'Action', kind: 'Wait', durationMs: 1000, holdMovement: false },
        ] },
        { id: 'cast', type: 'Action', kind: 'Cast', attack: 'test', join: monsterId === 'kraken' ? 'scheduled' : 'finished' },
      ] },
    }],
  };
}

/** 使用真實首領、選招與有序佇列，只替換本測試模組的招式資料。 */
function setup(defId = 'strouf') {
  const data = schema.parse(definition(defId)).trees[0]!;
  const monster = createRuntimeMonster({
    defId, id: 21, x: 500, y: 500, elapsedSec: 0, difficulty: DEFAULT_DIFFICULTY,
    stageTier: 1, gemExpMult: 1, elite: false,
  })!;
  let controller = new BossAttackController();
  controller.reset(12);
  const target = { x: 505, y: 500 };
  const damage: number[] = [];
  const host: BossAttackHost = {
    nowMs: 3000, bounds: { width: 1500, height: 1500, spawnX: 500, spawnY: 500 },
    cadence: 1, gcdMultiplier: 0, allowSummons: true, endless: false,
    target: () => target, emit: () => undefined, spawn: () => true, spawnBellGuardian: () => undefined,
    hurt: (amount) => { damage.push(amount); return ActionEvent.OnHit; },
  };
  const lookup = vi.spyOn(catalog, 'bossTreeDefinition').mockReturnValue(data);
  try {
    controller.update(monster, host);
  } finally {
    lookup.mockRestore();
  }
  return {
    monster, target, damage, host,
    snapshot: () => controller.captureTree(monster)!,
    tick: (nowMs: number) => controller.update(monster, { ...host, nowMs }),
    /** 同時還原場次與首領快照，後續步進不得再次施放。 */
    resume(nowMs: number) {
      const saved = JSON.parse(JSON.stringify(controller.captureTree(monster)));
      const director = controller.captureTreeDirector(nowMs);
      controller = new BossAttackController();
      controller.restoreTreeDirector(director);
      controller.restoreTree(monster, saved, nowMs);
    },
  };
}

it('等待與預警都能讀檔。跨步補算保留到期時間與原始目標，落空仍觸發預警完成', () => {
  const run = setup();
  expect(run.snapshot().queue).toMatchObject([{ type: 'actionTimer', at: 3050 }]);
  run.resume(3025);
  run.target.x = 800;
  run.tick(3100);
  expect(run.snapshot().queue).toMatchObject([{ type: 'impact', at: 3150, area: { x: 505 } }]);
  run.resume(3110);
  run.tick(3200);
  expect(run.damage).toEqual([]);
  expect(run.snapshot().queue).toMatchObject([{ at: 3250, area: { x: 505, radius: 51 } }]);
  run.tick(3250);
  expect(run.snapshot().queue).toEqual([]);
});

it('實際傷害與擊殺各觸發一次。防禦成功時只觸發預警完成', () => {
  for (const [result, radii] of [
    [undefined, [51]], [ActionEvent.OnHit, [51, 52]], [ActionEvent.OnKill, [51, 52, 53]],
  ] as const) {
    const run = setup();
    run.host.hurt = () => result;
    run.tick(3150);
    run.tick(3151);
    expect(run.snapshot().queue.map((task) => task.type === 'impact' && task.area.radius)).toEqual(radii);
  }
});

it('同一首領在同一時刻施放兩次，接續工作保留各自的目標與來源', () => {
  const run = setup('kraken');
  run.target.x = 820;
  run.tick(3000);
  run.resume(3010);
  // 登記兩次後移出施放範圍，讓零冷卻的測試首領只結算已登記的工作。
  run.target.x = 2600;
  run.tick(3050);
  expect(run.snapshot().queue).toMatchObject([
    { type: 'impact', handle: 1, area: { x: 505 } },
    { type: 'impact', handle: 2, area: { x: 820 } },
  ]);
});

it('被搶占的計時器與預警都會撤銷，停止時不會發出到期通知', () => {
  for (const at of [3020, 3100]) {
    const run = setup();
    run.monster.hp = run.monster.maxHp * 0.05;
    run.tick(at);
    expect(run.snapshot().queue).toEqual([]);
    run.tick(3350);
    expect(run.damage).toEqual([]);
    expect(run.snapshot().queue).toEqual([]);
  }
});

it('首領受反傷死亡時不會登記命中與擊殺分支', () => {
  const run = setup();
  run.host.hurt = () => { run.monster.dead = true; return ActionEvent.OnKill; };
  run.tick(3150);
  expect(run.snapshot().queue.map((task) => task.type === 'impact' && task.area.radius)).toEqual([51]);
  run.tick(3250);
  expect(run.snapshot()).toBeUndefined();
});

it('相同種子及輸入以細步或大步重播，結果與續玩一致', () => {
  const direct = setup();
  const replay = setup();
  direct.tick(3250);
  for (const at of [3050, 3100, 3150, 3200, 3250]) {
    replay.tick(at);
    if (at === 3150) replay.resume(at);
  }
  expect(replay.damage).toHaveLength(3);
  expect(replay.damage).toEqual(direct.damage);
  expect(replay.snapshot()).toEqual(direct.snapshot());
});

it('讀檔遇到不同版本的時間軸時拒絕接續', () => {
  const run = setup();
  const saved = bossTreeSnapshotSchema.parse(run.snapshot());
  const timer = saved.queue[0]!;
  if (timer.type !== 'actionTimer') throw new Error('缺少計時器。');
  timer.continuation.timelineId = 'test.v2';
  expect(() => new BossAttackController().restoreTree(run.monster, saved, 3010)).toThrow(/不相容/);
});

it('無法發出的事件在資料驗證階段就會被拒絕', () => {
  const invalid: BossTimelineStep[] = [steps[0]!, { id: 'bad', type: 'Pose', after: { nodeId: 'pause', signal: 'OnHit' } }];
  expect(schema.safeParse(definition('strouf', invalid)).success).toBe(false);
});
