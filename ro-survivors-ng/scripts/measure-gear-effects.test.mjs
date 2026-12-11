import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadBattleRules, playBattle, probeGearTriggers, summarizeMetric } from './measure-gear-effects.mjs';

test('同種子跨職業配對一起重抽，增幅採兩組平均值之比', () => {
  const pairs = [
    { seed: 11, off: { dps: 100 }, on: { dps: 120 } },
    { seed: 11, off: { dps: 100 }, on: { dps: 100 } },
    { seed: 12, off: { dps: 200 }, on: { dps: 240 } },
  ];
  const result = summarizeMetric(pairs, 'dps', () => 0, 20);
  assert.equal(result.n, 3);
  assert.ok(Math.abs(result.lift - 15) < 1e-12);
  assert.ok(result.ci.every((bound) => Math.abs(bound - 10) < 1e-12));
});

test('基準為零及有效生命不可估的配對不產生誤導區間', () => {
  const pairs = [
    { seed: 11, off: { effectiveHp: null, rareCollected: 0 }, on: { effectiveHp: 400, rareCollected: 1 } },
    { seed: 12, off: { effectiveHp: 350, rareCollected: 0 }, on: { effectiveHp: 350, rareCollected: 0 } },
  ];
  const rare = summarizeMetric(pairs, 'rareCollected', () => 0, 20);
  assert.equal(rare.n, 2);
  assert.equal(rare.lift, null);
  assert.equal(rare.ci, null);
  const life = summarizeMetric(pairs, 'effectiveHp', () => 0, 20);
  assert.equal(life.n, 1);
  assert.equal(life.lift, 0);
  assert.equal(life.ci, null);
});

test('正式模擬依裝備載入效果，固定種子可重現相同紀錄', async () => {
  const api = await loadBattleRules();
  const scenario = { job: 'swordsman', stage: 'prontera', seed: 41501, seconds: 12 };
  const run = playBattle(api, { ...scenario, effectIds: ['silent_watch'] });
  assert.deepEqual(run, playBattle(api, { ...scenario, effectIds: ['silent_watch'], publishFrames: true }));
  const control = playBattle(api, { ...scenario, effectIds: [] });
  assert.equal(control.triggers, 0);
  assert.ok(run.triggers >= 1);
  assert.ok(run.dps > 0);
  assert.equal(run.survivalSec, scenario.seconds);
  assert.ok(run.shieldAbsorbed >= 0);

  const { spark, stigmata } = probeGearTriggers(api);
  assert.equal(spark.off.triggered, 0);
  assert.equal(spark.on.triggered, 1);
  assert.ok(stigmata.on.realized > stigmata.off.realized);
});
