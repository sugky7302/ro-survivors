import assert from 'node:assert/strict';

// 僅記錄有完整起訖的區段。不同執行緒的區段可能重疊，不能加總成幀時間。
const mainEvents = new Set(['UpdateLayoutTree', 'Layout', 'PrePaint', 'Paint', 'Layerize', 'Commit']);
const compositorEvents = new Set(['RasterTask', 'DrawFrame', 'Display::DrawAndSwap', 'GPUTask']);

/** 依事件類型統計取樣區間內的耗時。缺少完整事件時省略該欄，避免推論成本為零。 */
function summarizeComposition(events, from, to) {
  const summary = {};
  for (const event of events) {
    if (event.ph !== 'X' || event.ts < from.ts || event.ts + event.dur > to.ts) continue;
    if (mainEvents.has(event.name) && (event.pid !== from.pid || event.tid !== from.tid)) continue;
    const row = summary[event.name] ??= { count: 0, totalMs: 0, maxMs: 0 };
    row.count++;
    row.totalMs += event.dur / 1000;
    row.maxMs = Math.max(row.maxMs, event.dur / 1000);
  }
  return summary;
}

/** 從取樣標記分隔分析區間。合成分析與 V8 配置抽樣分輪執行，避免兩種探針互相干擾。 */
export async function startTrace(cdp, { composition = false } = {}) {
  const events = [];
  const offData = cdp.conn.on('Tracing.dataCollected', ({ value }) => {
    for (const event of value) {
      if (event.name === 'density-start' || event.name === 'density-end') events.push(event);
      else if (composition
        ? mainEvents.has(event.name) || compositorEvents.has(event.name)
        : event.name === 'MajorGC' || event.name === 'MinorGC') events.push(event);
    }
  });
  await cdp.send('Tracing.start', {
    categories: composition ? 'devtools.timeline,blink.user_timing,cc,viz,gpu' : 'devtools.timeline,v8,blink.user_timing',
    transferMode: 'ReportEvents',
  });
  if (!composition) await cdp.send('HeapProfiler.startSampling', {
    samplingInterval: 32768, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true,
  });
  return async () => {
    const sampling = composition ? null : await cdp.send('HeapProfiler.stopSampling');
    const complete = Promise.withResolvers();
    const offEnd = cdp.conn.on('Tracing.tracingComplete', complete.resolve);
    try {
      await cdp.send('Tracing.end');
      const report = await complete.promise;
      assert.ok(!report.dataLossOccurred, 'Chrome 遺失追蹤事件');
    } finally {
      offData();
      offEnd();
    }
    const from = events.find(event => event.name === 'density-start');
    const to = events.find(event => event.name === 'density-end');
    assert.ok(from && to && from.ts < to.ts);
    if (composition) return summarizeComposition(events, from, to);
    const { profile } = sampling;
    const gc = events.filter(event => event.pid === from.pid && event.tid === from.tid &&
      event.ph === 'X' && event.ts >= from.ts && event.ts < to.ts &&
      ['MajorGC', 'MinorGC'].includes(event.name));
    return {
      sampledBytes: profile.samples.reduce((total, sample) => total + sample.size, 0),
      samples: profile.samples.length,
      minor: gc.filter(event => event.name === 'MinorGC').length,
      major: gc.filter(event => event.name === 'MajorGC').length,
      gcMs: gc.reduce((total, event) => total + event.dur / 1000, 0),
      longestMs: gc.length ? Math.max(...gc.map(event => event.dur)) / 1000 : null,
    };
  };
}
