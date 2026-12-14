import assert from 'node:assert/strict';
import { cpus } from 'node:os';
import { launchChrome } from '../cdp.mjs';
import { createBattleTestPlayer } from '../battle-test-player.mjs';
import { configFor, loadRuntime } from '../../scripts/battle-arena-baseline.mjs';
import { startTrace } from './trace.mjs';
import { spawnDensity } from './spawn.mjs';
import { installSession } from './session.mjs';

const config = configFor(loadRuntime(), 'mvp_arena', 40702);
config.character.stats.vit = 100000;
const url = 'http://127.0.0.1:' + Number(process.argv[2] ?? 4183);
const cdp = await launchChrome({ width: 1280, height: 800 });

/** 以最近秩統計每輪的幀時間和 CPU 耗時。 */
function stats(values) {
  assert.ok(values.length);
  values.sort((a, b) => a - b);
  /** 取累計達指定比例的最小觀測值。 */
  const at = p => values[Math.ceil(values.length * p) - 1];
  return { n: values.length, p50: at(.5), p95: at(.95), p99: at(.99), total: values.reduce((a, b) => a + b, 0) };
}

/** 每輪重新建立文件，保留隔離瀏覽器的資產快取。 */
async function measure(id, count, variant, trial) {
  const key = JSON.stringify('ro-survivors.run.v1.' + id);
  const { identifier } = await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
    // 前一輪離頁時會寫入檢查點。只清除隔離設定檔內這個臨時角色的單局。
    source: 'localStorage.removeItem(' + key + ');(' + installSession + ')(' +
      JSON.stringify(config) + ',' + spawnDensity + ',' +
      count + ',' + JSON.stringify(variant) + ')',
  });
  await cdp.goto(url + '/battle?stageId=mvp_arena&characterId=' + encodeURIComponent(id));
  await cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  await cdp.wait(() => cdp.evaluate(() => !!window.runSample), { timeoutMs: 30000 });
  await cdp.send('HeapProfiler.collectGarbage');
  const before = await cdp.send('Runtime.getHeapUsage');
  const stop = variant === 'trace' ? await startTrace(cdp) : null;
  const result = await cdp.evaluate(() => Promise.race([
    window.runSample(),
    new Promise((_, reject) => setTimeout(() => reject(new Error('模擬未完成')), 45000)),
  ]));
  if (stop) result.trace = await stop();
  const after = await cdp.send('Runtime.getHeapUsage');
  await cdp.send('HeapProfiler.collectGarbage');
  const retained = await cdp.send('Runtime.getHeapUsage');
  assert.equal(result.steps.length, 300);
  assert.equal(Math.round(result.gameMs), 5000);
  assert.ok(!cdp.consoleErrors.some(entry => entry.source === 'exception'));
  assert.equal(result.minEnemies, count);
  assert.equal(result.projectiles, count / 3);
  assert.ok(result.draws > 0);
  for (const key of ['steps', 'intervals', 'renders', 'submissions']) result[key] = stats(result[key]);
  console.error(count, variant, trial, result.intervals.p95, result.draws);
  return { count, variant, trial, ...result, heap: [before.usedSize, after.usedSize, retained.usedSize] };
}

try {
  const id = await createBattleTestPlayer(cdp, url);
  const browser = (await cdp.send('Browser.getVersion')).product;
  const runs = [];
  const variant = process.argv[3] ?? 'full';
  assert.ok(['full', 'numbersOff', 'soundOff', 'hudPaintOff', 'trace', 'hudPair'].includes(variant));
  const counts = variant === 'full' || variant === 'trace' ? [75, 375, 750, 1500] : [1500];
  for (const count of counts) {
    for (let trial = 0; trial <= 3; trial++) {
      // 交替每對的順序，減少暖機與持續負載偏向同一組的機會。
      const modes = variant === 'hudPair' ? ['full', 'hudPaintOff'] : [variant];
      if (trial % 2) modes.reverse();
      for (const mode of modes) runs.push(await measure(id, count, mode, trial));
    }
  }
  console.log(JSON.stringify({ browser, cpu: cpus()[0].model, viewport: [1280, 800], seed: config.seed, runs }, null, 2));
} catch (error) {
  console.error(cdp.consoleErrors.slice(-3), await cdp.evaluate(() => document.body.innerText.slice(0, 200)));
  throw error;
} finally {
  await cdp.close();
}
