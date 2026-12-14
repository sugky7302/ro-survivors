import { observeLifetime } from './density/lifetime.mjs';
import { createBattleTestPlayer } from './battle-test-player.mjs';
import assert from 'node:assert/strict';
import { launchChrome } from './cdp.mjs';

const url = 'http://127.0.0.1:' + Number(process.argv[2] ?? 4173);
const training = process.argv[3] === 'training';
const soak = process.argv[4] === 'soak';
assert.ok(!soak || training, '長局使用不會自動結算的訓練場');
const lifetime = process.argv[4] === 'lifetime';
const cycles = Number(process.env.QA_CYCLES ?? 10);
assert.ok(Number.isSafeInteger(cycles) && cycles >= 10, '換場測試至少執行十輪');
const metal = process.env.QA_METAL === '1';
const cdp = await launchChrome({ width: 1280, height: 800, metal });

/** 在戰鬥畫布存在時取樣幀間隔。只有生命週期分析輪額外辨認含冷卻遮罩更新的批次。 */
async function sample(analyzeHud, duration = 3000) {
  const frames = [];
  let hudBatches = 0;
  let cooldownBatches = 0;
  const observer = new MutationObserver(records => {
    hudBatches++;
    if (analyzeHud && records.some(record =>
      record.attributeName === 'style' && record.target.hasAttribute('data-cd'))) cooldownBatches++;
  });
  observer.observe(document.querySelector('battle-hud'), {
    subtree: true, attributes: true, childList: true, characterData: true,
  });
  const calls = window.drawCount;
  let last = await new Promise(requestAnimationFrame);
  const start = last;
  while (last - start < duration) {
    const now = await new Promise(requestAnimationFrame);
    frames.push(now - last);
    last = now;
  }
  observer.disconnect();
  const sorted = frames.toSorted((a, b) => a - b);
  /** 取最小的涵蓋指定比例樣本的幀間隔。 */
  const percentile = (p) => sorted[Math.ceil(p * frames.length) - 1];
  return { hudBatches, cooldownBatches: analyzeHud ? cooldownBatches : null,
    frames: frames.length, elapsed: last - start, draws: window.drawCount - calls,
    p50: percentile(.50), p95: percentile(.95), p99: percentile(.99) };
}

/** 僅在隔離的 QA 文件內統計 WebGL2 繪製，不修改遊戲或渲染參數。 */
function observeDraws() {
  window.drawCount = 0;
  // 只保存數字。避免量測器持有畫布、貼圖或音效節點。
  window.resources = { contextsLost: 0, audio: 0 };
  const contexts = new WeakSet();
  const prototype = WebGL2RenderingContext.prototype;
  for (const kind of ['Buffer', 'Texture', 'Program', 'VertexArray', 'Framebuffer', 'Renderbuffer']) {
    const active = new WeakSet();
    window.resources[kind] = 0;
    const create = prototype['create' + kind];
    const destroy = prototype['delete' + kind];
    prototype['create' + kind] = function (...args) {
      const value = create.apply(this, args);
      if (value && this.canvas.matches?.('.battle-canvas')) {
        if (!contexts.has(this)) {
          contexts.add(this);
          this.canvas.addEventListener('webglcontextlost', () => window.resources.contextsLost++);
        }
        active.add(value);
        window.resources[kind]++;
      }
      return value;
    };
    prototype['delete' + kind] = function (value) {
      destroy.call(this, value);
      if (active.delete(value)) window.resources[kind]--;
    };
  }
  // context 關閉時可能收不到 ended。保留原始事件差值，另核對 GC 後仍能播放的音源。
  const pending = new Set();
  window.readAudio = () => {
    let open = 0;
    let closed = 0;
    for (const ref of pending) {
      const source = ref.deref();
      if (!source) pending.delete(ref);
      else if (source.context.state === 'closed') closed++;
      else open++;
    }
    return { open, closed };
  };
  for (const type of [AudioBufferSourceNode, OscillatorNode]) {
    const start = type.prototype.start;
    type.prototype.start = function (...args) {
      start.apply(this, args);
      window.resources.audio++;
      const ref = new WeakRef(this);
      pending.add(ref);
      this.addEventListener('ended', () => {
        pending.delete(ref);
        window.resources.audio--;
      }, { once: true });
    };
  }
  for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
    const original = WebGL2RenderingContext.prototype[name];
    WebGL2RenderingContext.prototype[name] = function (...args) {
      window.drawCount++;
      return original.apply(this, args);
    };
  }
}

try {
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: '(' + observeDraws + ')()' });
  if (lifetime) {
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: '(' + observeLifetime + ')()' });
  }
  if (soak) {
    // 只弱引用當局。切回廣場時探針不能持有整個場景。
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: 'window.profileSession = arena => { window.battleRef = new WeakRef(arena); }',
    });
  }
  const id = await createBattleTestPlayer(cdp, url);
  const browser = await cdp.send('Browser.getVersion');
  const runs = [];
  const windows = [];
  let checkpoint;
  const key = 'ro-survivors.run.v1.' + id;
  let gpu;
  for (let cycle = 1; cycle <= cycles; cycle++) {
    if (cycle === 1) {
      const path = training ? '/training-ground?' : '/battle?stageId=prontera&';
      await cdp.goto(url + path + 'characterId=' + encodeURIComponent(id));
      await cdp.evaluate(() => { window.profileDocument = true; });
    } else if (training) {
      await cdp.evaluate(characterId => {
        history.pushState(null, '', '/training-ground?' + new URLSearchParams({ characterId }));
        window.dispatchEvent(new PopStateEvent('popstate'));
      }, id);
    } else {
      // 只回復臨時角色的第一份快照。從廣場續玩，讓前一局的資源保留問題可被觀測。
      await cdp.evaluate((key, value, characterId) => {
        localStorage.setItem(key, value);
        // 在同一文件觸發 Angular 路由，排除 NPC 距離及整頁載入的影響。
        const query = new URLSearchParams({ stageId: 'prontera', characterId, resume: '1' });
        history.pushState(null, '', '/battle?' + query);
        window.dispatchEvent(new PopStateEvent('popstate'));
      }, key, checkpoint, id);
    }
    await cdp.wait('[data-testid="hud-name"]', { timeoutMs: 30000 });
    if (training) await cdp.wait('dps-meter .dps-row', { timeoutMs: 30000 });
    await cdp.wait(800);
    if (cycle === 1) {
      gpu = await cdp.evaluate(() => {
        const gl = document.querySelector('canvas.battle-canvas').getContext('webgl2');
        const debug = gl.getExtension('WEBGL_debug_renderer_info');
        return debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL);
      });
      if (metal) assert.match(gpu, /Metal/i);
    }
    const frame = cycle <= 4 ? await cdp.evaluate(sample, lifetime) : null;
    if (frame) assert.ok(frame.draws > 0, '取樣期間未偵測到 WebGL2 繪製');
    if (soak && cycle === 1) {
      // 分段讀取，避免單次 CDP 呼叫超時。十五分鐘內不強制回收或重建角色。
      const start = await cdp.evaluate(() => [performance.now(), window.battleRef.deref().state.wave.elapsedMs]);
      do {
        const segment = await cdp.evaluate(sample, false, 15000);
        const [wall, game] = await cdp.evaluate(() => [performance.now(), window.battleRef.deref().state.wave.elapsedMs]);
        const heap = await cdp.send('Runtime.getHeapUsage');
        const dom = await cdp.send('Memory.getDOMCounters');
        windows.push({ wall: wall - start[0], game: game - start[1], heap: heap.usedSize, dom, segment });
        assert.ok(segment.draws > 0);
        console.error('長局秒數', Math.round((wall - start[0]) / 1000), Math.round((game - start[1]) / 1000));
      } while (windows.at(-1).wall < 900000);
    }
    if (training) {
      await cdp.click('main[aria-labelledby="training-heading"] header a');
    } else {
      await cdp.pressKey('Escape');
      const exit = 'pause-summary .pause-btns button:nth-of-type(3)';
      await cdp.wait(exit);
      await cdp.click(exit);
    }
    await cdp.wait('app-town canvas.town-canvas', { timeoutMs: 25000 });
    await cdp.wait(500);
    if (!training && cycle === 1) {
      checkpoint = await cdp.evaluate(key => localStorage.getItem(key), key);
      assert.ok(checkpoint, '預熱後未建立快照');
    }
    assert.equal(await cdp.evaluate(() => window.profileDocument), true);
    await cdp.send('HeapProfiler.collectGarbage');
    const dom = await cdp.send('Memory.getDOMCounters');
    const heap = await cdp.send('Runtime.getHeapUsage');
    const after = await cdp.evaluate(() => ({
      resources: window.resources, audioSources: window.readAudio(),
      battleCanvas: document.querySelectorAll('canvas.battle-canvas').length,
      townCanvas: document.querySelectorAll('canvas.town-canvas').length,
    }));
    assert.equal(after.battleCanvas, 0);
    assert.equal(after.townCanvas, 1);
    if (lifetime) {
      after.lifetime = await cdp.evaluate(() => window.readLifetime());
      assert.equal(after.lifetime.visits, cycle);
    }
    runs.push({ dom, cycle, warmup: cycle === 1, frame, after, heap });
    console.error('已完成第 ' + cycle + ' 次進出');
  }
  console.log(JSON.stringify({ browser: browser.product, gpu, ...(soak && { windows }), mode: training ? 'training' : 'prontera', viewport: [1280, 800], runs }, null, 2));
} finally {
  await cdp.close();
}
