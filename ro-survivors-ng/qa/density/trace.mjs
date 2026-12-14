import assert from 'node:assert/strict';

/** 另跑分析輪。只保留主執行緒的 GC 區間與 V8 抽樣配置總量。 */
export async function startTrace(cdp) {
  const events = [];
  const offData = cdp.conn.on('Tracing.dataCollected', ({ value }) => {
    for (const event of value) {
      if (['density-start', 'density-end', 'MajorGC', 'MinorGC'].includes(event.name)) events.push(event);
    }
  });
  await cdp.send('Tracing.start', {
    categories: 'devtools.timeline,v8,blink.user_timing', transferMode: 'ReportEvents',
  });
  await cdp.send('HeapProfiler.startSampling', {
    samplingInterval: 32768, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true,
  });
  return async () => {
    const { profile } = await cdp.send('HeapProfiler.stopSampling');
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
