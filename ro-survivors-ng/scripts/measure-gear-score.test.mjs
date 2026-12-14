import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { distribution, fitCurve, measure, measurementMarkdown, projectIntrinsic, readCurve } from './measure-gear-score.mjs';

test('分位數對排序與非整數樣本位置保持一致', () => {
  assert.deepEqual(distribution([40, 10, 30, 20]), { p10: 13, median: 25, p90: 37 });
  assert.deepEqual(distribution([7]), { p10: 7, median: 7, p90: 7 });
  assert.throws(() => distribution([]));
});

test('讀取第 11.2 節全部 21 格，拒絕缺列或重複列', async () => {
  const plan = await readFile(new URL('../../docs/equipment-tiering/PLAN.md', import.meta.url), 'utf8');
  const rows = readCurve(plan);
  assert.equal(rows.length, 21);
  assert.deepEqual(rows[0], { quality: -1, tier: 1, multiplier: 1.58, effect: 0, target: 5 });
  assert.deepEqual(rows.at(-1), { quality: 5, tier: 3, multiplier: 4.53, effect: 1.5, target: 97 });
  assert.throws(() => readCurve(plan.replace('| 粗糙 | 2 | T1 | T5 |', '| 粗糙 | 1 | T1 | T5 |')));
});

test('校準保留底材 GS 的遞增關係並計入實際效果，低分格預留捨入空間', () => {
  const target = { target: 97, multiplier: 4.53, effect: 1.5 };
  const fit = fitCurve([20, 45, 61, 105, 210], target);
  assert.equal(projectIntrinsic(fit.center, 1.5, target, fit), 97);
  assert.ok(projectIntrinsic(20, 1.5, target, fit) < projectIntrinsic(210, 1.5, target, fit));
  assert.ok(projectIntrinsic(105, 0.25, target, fit) < projectIntrinsic(105, 1.5, target, fit));
  const low = { target: 5, multiplier: 1.58, effect: 0 };
  const lowFit = fitCurve([0, 2, 5, 10, 30], low);
  assert.equal(projectIntrinsic(2, 0, low, lowFit), 5);
  assert.equal(projectIntrinsic(10, 0, low, lowFit), 5);
});

test('正式擲骰可重跑，涵蓋 21 格效果與全部常駐、擴充及季節關卡', async () => {
  const opts = { seed: 412, samples: 54 };
  const result = await measure(opts);
  assert.deepEqual(await measure(opts), result);
  assert.equal(result.rows.length, 21);
  for (const row of result.rows) {
    assert.notEqual(row.centerSeed, row.validationSeed);
    assert.equal(row.minor, row.quality >= 4 ? opts.samples : 0);
    assert.equal(row.gameplay, row.quality === 5 ? opts.samples : 0);
    assert.ok(Math.abs(row.projected.median - row.target) <= row.target * 0.1);
    assert.ok(Math.abs(row.production.median - row.target) <= row.target * 0.1);
    if (row.quality >= 2) assert.ok(row.tieredAffixes > 0);
    if (row.quality >= 0) {
      assert.notEqual(row.upgradeFitSeed, row.upgradeSeed);
      assert.ok(Math.abs(row.upgradedProduction.median - row.target) <= row.target * 0.1);
    } else {
      assert.equal(row.upgradedProduction, undefined);
    }
  }
  assert.equal(result.stages.length, 18);
  const dungeon = result.stages.find(row => row.stage === 'geffen_dungeon');
  assert.equal(dungeon.liveMin, 490);
  assert.ok(dungeon.tiers.every(tier => tier < 4));
  assert.equal(result.stages[0].proposedMin, 0);
  const reef = result.stages.find((stage) => stage.stage === 'deep_tide_rift');
  assert.equal(reef.currentMin, 2000);
  assert.equal(reef.liveMin, 935);
  assert.equal(reef.proposedMin % 5, 0);
  assert.ok(reef.proposedMin > result.stages.find((stage) => stage.stage === 'toy_factory').proposedMin);
  assert.match(measurementMarkdown(result), /舊制本體 P10／P50／P90/);
});
