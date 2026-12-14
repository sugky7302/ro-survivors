import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/** 比較相同密度與開關的三輪資料。先計算每輪比率，避免混用不同輪次的分母。 */
function summarize(runs) {
  assert.deepEqual(runs.map(r => r.trial), [0, 1, 2, 3]);
  const rows = runs.slice(1).map(run => {
    const { count, intervals, renders, submissions, steps, heap, draws, wallMs, trace, groups, poolStats } = run;
    if (run.maya) {
      assert.ok(run.minEnemies >= count && run.maya.eggs >= 6 && run.maya.enraged && run.maya.meteors > 0);
    } else {
      assert.equal(run.minEnemies, count);
      assert.equal(run.projectiles, count / 3);
    }
    assert.equal(steps.n, run.maya ? 600 : 300);
    assert.equal(intervals.n, renders.n - 1);
    assert.equal(Math.round(run.gameMs), run.maya ? 10000 : 5000);
    const seconds = wallMs / 1000;
    if (trace) {
      assert.equal(Object.values(groups).reduce((sum, value) => sum + value, 0), draws);
      const detail = run.detail;
      if (detail) {
        assert.equal(Object.values(detail.other).reduce((sum, value) => sum + value, 0), groups.other);
        assert.equal(detail.paints, renders.n);
        assert.ok(detail.batchPeak <= detail.capacity);
      }
      return {
        ...(detail && {
          warnings: detail.warnings / renders.n, minimaps: detail.minimaps, cooldowns: detail.cooldowns,
          batchPeak: detail.batchPeak, capacity: detail.capacity,
        }),
        calls: draws / renders.n,
        MiBPerSec: trace.sampledBytes / 2 ** 20 / seconds,
        MiBPerGameSec: trace.sampledBytes / 2 ** 20 / (run.gameMs / 1000),
        minor: trace.minor, major: trace.major, gcMs: trace.gcMs, longestMs: trace.longestMs,
        projectiles: groups.projectiles / renders.n, monsters: groups.monsters / renders.n,
        numbers: groups.numbers / renders.n, other: groups.other / renders.n,
        projectilePct: 100 * groups.projectiles / draws,
      };
    }
    const pipeline = run.pipeline;
    return {
      ...(pipeline && {
        pendingPct: 100 * pipeline.pending / (pipeline.ready + pipeline.pending),
        hudMsPerPaint: pipeline.hudMs / pipeline.paints,
        ...Object.fromEntries(Object.entries(run.composition).map(([name, event]) =>
          [name + 'MsPerFrame', event.totalMs / renders.n])),
      }),
      ...(run.pace && { pace: run.pace, driftMs: run.driftMs, speed: run.gameMs / wallMs }),
      ...(run.maya && { eggs: run.maya.eggs, soldiers: run.maya.soldiers, meteors: run.maya.meteors }),
      p50: intervals.p50, p95: intervals.p95, p99: intervals.p99, step95: steps.p95,
      render95: renders.p95, submit95: submissions.p95, calls: draws / renders.n,
      hud: run.hudBatches, fps: renders.n / seconds, seconds,
      requests: poolStats.requests, hitPct: poolStats.requests ? 100 * poolStats.hits / poolStats.requests : null,
      peak: poolStats.peak, startMiB: heap[0] / 2 ** 20, endMiB: heap[1] / 2 ** 20, gcMiB: heap[2] / 2 ** 20,
    };
  });
  const summary = {};
  for (const key of new Set(rows.flatMap(row => Object.keys(row)))) {
    const values = rows.map(row => row[key]);
    // 缺值表示本輪沒有這種事件，不把它當作零毫秒或零命中率。
    summary[key] = values.every(Number.isFinite) ? Number(values.sort((a, b) => a - b)[1].toFixed(2)) : null;
  }
  return summary;
}

assert.ok(process.argv.length > 2, '請指定密度測試的 JSON 路徑');
for (const path of process.argv.slice(2)) {
  const { runs } = JSON.parse(readFileSync(path, 'utf8'));
  for (const group of Map.groupBy(runs, run => [run.variant, run.count, run.pace ?? 1].join('-')).values()) {
    console.log(group[0].variant, group[0].count, JSON.stringify(summarize(group)));
  }
}
