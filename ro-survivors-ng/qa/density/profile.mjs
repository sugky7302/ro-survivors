import assert from 'node:assert/strict';
import { cpus } from 'node:os';
import { launchChrome } from '../cdp.mjs';
import { createBattleTestPlayer } from '../battle-test-player.mjs';
import { configFor, loadRuntime } from '../../scripts/battle-arena-baseline.mjs';
import { startTrace } from './trace.mjs';
import { prepareMaya, spawnDensity } from './spawn.mjs';
import { installSession } from './session.mjs';

const config = configFor(loadRuntime(), 'mvp_arena', 40702);
config.character.stats.vit = 100000;
const url = 'http://127.0.0.1:' + Number(process.argv[2] ?? 4183);
const metal = process.env.QA_METAL === '1';
const composition = process.argv[3] === 'composition';
const matrix = process.argv[3] === 'matrix';
const maya = ['maya', 'mayaTrace'].includes(process.argv[3]);
if (maya) {
  config.bossPhaseRules = 1;
  config.character.equipped.shoes = 'boots';
  config.stash.inventory.push({ uid: 'boots', itemId: 2404, quality: 3, tier: 1, ilvl: 15,
    affixes: [], cards: [4168], refine: 0 });
}
const cdp = await launchChrome({ width: 1280, height: 800, metal });

/** 以最近秩統計每輪的幀時間和 CPU 耗時。 */
function stats(values) {
  assert.ok(values.length);
  values.sort((a, b) => a - b);
  /** 取累計達指定比例的最小觀測值。 */
  const at = p => values[Math.ceil(values.length * p) - 1];
  return { n: values.length, p50: at(.5), p95: at(.95), p99: at(.99), total: values.reduce((a, b) => a + b, 0) };
}

/** 每輪重新建立文件，保留隔離瀏覽器的資產快取。 */
async function measure(origin, id, count, variant, trial, pace) {
  const key = JSON.stringify('ro-survivors.run.v1.' + id);
  const { identifier } = await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
    // 前一輪離頁時會寫入檢查點。只清除隔離設定檔內這個臨時角色的單局。
    source: 'localStorage.removeItem(' + key + ');(' + installSession + ')(' +
      JSON.stringify({ ...config, difficulty: { ...config.difficulty, pace } }) + ',' + spawnDensity + ',' +
      count + ',' + JSON.stringify(variant) + ',' + composition + ',' + (maya ? prepareMaya : 'null') + ')',
  });
  await cdp.goto(origin + '/battle?stageId=mvp_arena&characterId=' + encodeURIComponent(id));
  await cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  await cdp.wait(() => cdp.evaluate(() => !!window.runSample), { timeoutMs: 30000 });
  await cdp.send('HeapProfiler.collectGarbage');
  const before = await cdp.send('Runtime.getHeapUsage');
  const stop = variant === 'trace' || composition ? await startTrace(cdp, { composition }) : null;
  const result = await cdp.evaluate(timeout => Promise.race([
    window.runSample(),
    new Promise((_, reject) => setTimeout(() => reject(new Error('模擬未完成')), timeout)),
  ]), maya ? 180000 : 90000);
  if (composition) {
    result.composition = await stop();
    const { ready, pending, paints } = result.pipeline;
    assert.equal(ready + pending, result.intervals.length);
    assert.equal(paints, result.renders.length);
  } else if (stop) {
    result.trace = await stop();
  }
  const after = await cdp.send('Runtime.getHeapUsage');
  await cdp.send('HeapProfiler.collectGarbage');
  const retained = await cdp.send('Runtime.getHeapUsage');
  assert.equal(result.steps.length, maya ? 600 : 300);
  assert.equal(Math.round(result.gameMs), maya ? 10000 : 5000);
  assert.ok(!cdp.consoleErrors.some(entry => entry.source === 'exception'));
  if (maya) {
    assert.ok(result.maya.eggs >= 6 && result.maya.enraged && result.maya.meteors > 0);
    assert.ok(result.minEnemies >= count);
  } else {
    assert.equal(result.minEnemies, count);
    assert.equal(result.projectiles, count / 3);
  }
  assert.equal(result.pace, pace);
  result.driftMs = result.gameMs - result.wallMs * pace;
  assert.ok(result.draws > 0);
  if (metal) assert.match(result.gpu, /Metal/i);
  for (const key of ['steps', 'intervals', 'renders', 'submissions']) result[key] = stats(result[key]);
  console.error(count, variant, pace, trial, result.intervals.p95, result.draws);
  return { count, variant, trial, ...result, heap: [before.usedSize, after.usedSize, retained.usedSize] };
}

try {
  const id = await createBattleTestPlayer(cdp, url);
  const browser = (await cdp.send('Browser.getVersion')).product;
  const runs = [];
  const variant = process.argv[3] ?? 'full';
  const modesByVariant = {
    matrix: ['full'],
    maya: ['maya'],
    mayaTrace: ['trace'],
    switches: ['full', 'numbersOff', 'soundOff', 'hudPaintOff', 'trace'],
    full: ['full'],
    numbersOff: ['numbersOff'],
    soundOff: ['soundOff'],
    hudPaintOff: ['hudPaintOff'],
    trace: ['trace'],
    trace20: ['trace'],
    compare: ['before', 'full'],
    hudPair: ['full', 'hudPaintOff'],
    hudParts: ['full', 'cooldownOff', 'minimapOff'],
    soundPair: ['full', 'soundOff'],
    composition: ['full', 'hudPaintOff'],
  };
  assert.ok(Object.hasOwn(modesByVariant, variant), '未知的密度測試組合');
  const modes = modesByVariant[variant];
  const baseline = variant === 'compare' ? 'http://127.0.0.1:' + Number(process.argv[4]) : null;
  const baselineId = baseline ? await createBattleTestPlayer(cdp, baseline) : null;
  const counts = matrix || variant === 'full' || variant === 'trace' ? [75, 375, 750, 1500] : [1500];
  for (const pace of matrix ? [1, 2, 3] : [1]) for (const count of counts) {
    for (let trial = 0; trial <= 3; trial++) {
      // 兩個版本使用不同連接埠，避免角色、檢查點及快取互相覆蓋。
      for (const mode of trial % 2 ? modes.toReversed() : modes) {
        const old = mode === 'before';
        runs.push(await measure(old ? baseline : url, old ? baselineId : id, count, mode, trial, pace));
      }
    }
  }
  console.log(JSON.stringify({ browser, cpu: cpus()[0].model, viewport: [1280, 800], seed: config.seed, runs }, null, 2));
} catch (error) {
  console.error(cdp.consoleErrors.slice(-3), await cdp.evaluate(() => document.body.innerText.slice(0, 200)));
  throw error;
} finally {
  await cdp.close();
}
