import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { configFor, loadRuntime } from './battle-arena-baseline.mjs';

const { chromium } = createRequire(import.meta.url)(process.argv[2] || 'playwright');
const root = resolve(process.argv[3] || resolve(import.meta.dirname, '../dist/ro-survivors-ng/browser'));
const assets = resolve(import.meta.dirname, '../release');
const touch = process.argv.includes('--touch');
const diagnostic = process.argv.includes('--diagnostic');
// 既有無頭模式在 macOS 使用 SwiftShader。另測完整 Chromium，並記錄實際後端。
const gpu = process.argv.includes('--gpu');
const traceHit = process.argv.includes('--hit');
// 軟體渲染在高負載下可能於第 60 幀前進入結算。命中診斷僅看開場，正式量測仍取 60 幀。
const frames = diagnostic || (gpu && traceHit) || process.argv.includes('--long') ? 240 : traceHit ? 30 : 60;
const seed = 20261214;
const api = loadRuntime();
const config = configFor(api, 'prontera', seed);
const { character, stash } = config;

/** 將相同的合成戰鬥存入隔離頁面，兩版都經由城鎮續玩進入正式渲染。 */
function fixture(count) {
  const { simulator: sim } = api.startExpedition(config, {
    seed, debugEvents: false, walkGrid: null, isWalkable: () => true,
  });
  for (let i = 0; i < count; i++) {
    const angle = 2 * Math.PI * i / count;
    const radius = 110 + (i % 9) * 20;
    const id = sim.spawnTestMonster({ defId: 'poring', x: sim.playerX + Math.cos(angle) * radius,
      y: sim.playerY + Math.sin(angle) * radius, hp: 50000, bornAtSec: -1 });
    if (id === null) throw Error('無法生成樣本');
  }
  const snapshot = sim.toSnapshot(1800000000000);
  if (snapshot.skillAtomState?.monsters?.length !== count) throw Error('快照沒有保存指定怪群');
  return api.encodeRunSnapshot(snapshot);
}

/** 每組第一輪只暖機。量測瀏覽器的畫面回呼間距，另計回收後的 JavaScript 堆積。 */
async function sample(browser, count) {
  const save = fixture(count);
  const page = await browser.newPage({ hasTouch: touch, viewport: { width: touch ? 390 : 1200, height: 800 },
    serviceWorkers: 'block' });
  const client = await page.context().newCDPSession(page);
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    const folder = url.pathname.startsWith('/assets/') ? assets : root;
    const file = resolve(folder, '.' + (url.pathname === '/town' ? '/index.html' : url.pathname));
    if (url.origin !== 'http://localhost' || !file.startsWith(folder + '/') || !existsSync(file)) return route.abort();
    return route.fulfill({ path: file });
  });
  await page.addInitScript(({ character, stash, save }) => {
    localStorage.setItem('ro-survivors.characters.v1', JSON.stringify([character]));
    localStorage.setItem('ro-survivors.selected-character.v1', character.id);
    localStorage.setItem('ro-survivors.account.v1', JSON.stringify(stash));
    localStorage.setItem('ro-survivors.run.v1.' + character.id, save);
  }, { character, stash, save });
  // 只在獨立診斷輪包裝 WebGL。靠實際火花程式的首次繪製定位命中，不假設普攻發生在第幾幀。
  if (traceHit) await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype;
    const { shaderSource, attachShader, linkProgram, useProgram, drawArrays } = gl;
    const sparks = new WeakSet();
    const programs = new WeakSet();
    const active = new WeakSet();
    const marks = window.hitMarks = { links: [], first: null };
    gl.shaderSource = function (shader, text) {
      if (text.includes('sparkFade')) sparks.add(shader);
      return shaderSource.call(this, shader, text);
    };
    gl.attachShader = function (program, shader) {
      if (sparks.has(shader)) programs.add(program);
      return attachShader.call(this, program, shader);
    };
    gl.linkProgram = function (program) {
      marks.links.push({ time: performance.now(), spark: programs.has(program) });
      return linkProgram.call(this, program);
    };
    gl.useProgram = function (program) {
      if (programs.has(program)) active.add(this);
      else active.delete(this);
      return useProgram.call(this, program);
    };
    // 暖機只繪製一點，實際命中即使開啟減少動態效果仍有四點以上。
    gl.drawArrays = function (mode, first, count) {
      if (marks.first === null && count > 1 && active.has(this)) marks.first = performance.now();
      return drawArrays.call(this, mode, first, count);
    };
  });
  const samples = [];
  try {
    const rounds = process.argv.includes('--smoke') ? 1 : 6;
    for (let run = 0; run < rounds; run++) {
      await page.goto('http://localhost/town');
      await page.locator('#lobby-prompt[data-npc=captain]').click();
      await page.locator('[data-action=depart]').click();
      await page.waitForTimeout(400);
      if (await page.locator('[data-action=confirm]').isVisible()) await page.locator('[data-action=confirm]').click();
      const resume = page.locator('.resume-actions button:first-child');
      // 兩個視窗一律使用同一啟動手勢，避免換頁後的觸控事件落到戰鬥介面上。
      const start = performance.now();
      await resume.click();
      await page.locator('.battle-root').waitFor();
      await page.locator('.battle-loading').waitFor({ state: 'hidden' });
      const readyMs = Math.round(performance.now() - start);
      const result = await page.evaluate(async ({ diagnostic, frames }) => {
        const longFrames = [];
        const observer = diagnostic ? new PerformanceObserver(entries => {
          for (const entry of entries.getEntries()) {
            longFrames.push({ ms: entry.startTime, duration: entry.duration, blocking: entry.blockingDuration,
              script: entry.scripts.reduce((n, s) => n + s.duration, 0) });
          }
        }) : null;
        observer?.observe({ type: 'long-animation-frame' });
        const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
        for (let i = 0; i < (window.hitMarks ? 2 : 10); i++) await frame();
        let previous = await frame();
        const origin = previous;
        const times = [];
        const hit = window.hitMarks;
        const warmup = [];
        for (let i = 0; i < frames; i++) {
          const current = await frame();
          if (diagnostic && document.querySelector('.pk-warmup')) warmup.push(i);
          times.push(current - previous);
          previous = current;
        }
        const sorted = [...times].sort((a, b) => a - b);
        const quantiles = [50, 95, 99].map(p => +sorted[Math.ceil(p * times.length / 100) - 1].toFixed(2));
        const skipped = times.reduce((total, ms) => total + Math.max(0, Math.round(ms * 0.06) - 1), 0);
        // 手機版預熱會建立 aria-hidden 的範例牌，只排除實際中斷戰鬥的選單。
        if (!document.querySelector('.battle-root canvas') ||
            document.querySelector('.picker-overlay:not(.pk-warmup) .pk-card, pause-summary .overlay')) {
          throw Error('未在戰鬥中');
        }
        observer?.disconnect();
        let impact;
        if (hit) {
          if (hit.first === null || hit.first < origin || hit.first > previous) throw Error('本輪未涵蓋首次命中');
          const offset = hit.first - origin;
          let at = 0;
          const gaps = times.filter(ms => {
            at += ms;
            return at >= offset - 50 && at - ms <= offset + 100;
          });
          impact = {
            offset: +offset.toFixed(2),
            peak: +Math.max(...gaps).toFixed(2),
            sparkLinks: hit.links.filter(link => link.spark).map(link => +(link.time - origin).toFixed(2)),
            linksAfterStart: hit.links.filter(link => link.time >= origin).length,
          };
        }
        return { quantiles, skipped, impact, times: times.map(t => +t.toFixed(2)),
          ...(diagnostic && { origin, longFrames, warmup }) };
      }, { diagnostic, frames });
      await client.send('HeapProfiler.collectGarbage');
      const { usedSize } = await client.send('Runtime.getHeapUsage');
      if (errors.length) throw Error(errors.join('\n'));
      if (run || rounds === 1) samples.push({ ...result, readyMs, retainedBytes: usedSize });
    }
  } catch (error) {
    console.error(errors.slice(0, 2), (await page.locator('body').innerText()).slice(-300));
    throw error;
  } finally {
    await page.close();
  }
  return { count, saveHash: createHash('sha256').update(save).digest('hex'), samples };
}

const browser = await chromium.launch(gpu ? { channel: 'chromium' } : {});
try {
  const probe = await browser.newPage();
  const renderer = await probe.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown';
  });
  await probe.close();
  const results = [];
  for (const count of diagnostic || process.argv.includes('--dense') ? [180] : [4, 180]) results.push(await sample(browser, count));
  console.log(JSON.stringify({ touch, seed, frames, renderer, chromium: browser.version(), results,
    version: JSON.parse(readFileSync(resolve(root, 'build-info.json'), 'utf8')),
    build: createHash('sha256').update(readFileSync(resolve(root, 'index.html'))).digest('hex') }));
} finally {
  await browser.close();
}
