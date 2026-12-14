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
      await resume.click();
      await page.locator('.battle-root').waitFor();
      await page.locator('.battle-loading').waitFor({ state: 'hidden' });
      const result = await page.evaluate(async diagnostic => {
        const longFrames = [];
        const observer = diagnostic ? new PerformanceObserver(entries => {
          for (const entry of entries.getEntries()) {
            longFrames.push({ ms: entry.startTime, duration: entry.duration, blocking: entry.blockingDuration,
              script: entry.scripts.reduce((n, s) => n + s.duration, 0) });
          }
        }) : null;
        observer?.observe({ type: 'long-animation-frame' });
        const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
        for (let i = 0; i < 10; i++) await frame();
        let previous = await frame();
        const origin = previous;
        const times = [];
        const warmup = [];
        for (let i = 0; i < (diagnostic ? 240 : 60); i++) {
          const current = await frame();
          if (diagnostic && document.querySelector('.pk-warmup')) warmup.push(i);
          times.push(current - previous);
          previous = current;
        }
        const sorted = [...times].sort((a, b) => a - b);
        const quantiles = [50, 95, 99].map(p => +sorted[Math.ceil(p * times.length / 100) - 1].toFixed(2));
        const skipped = times.reduce((total, ms) => total + Math.max(0, Math.round(ms * 0.06) - 1), 0);
        // 手機版預熱會建立 aria-hidden 的範例牌，只排除實際中斷戰鬥的選單。
        if (!document.querySelector('.battle-root canvas') || document.querySelector('.picker-overlay:not(.pk-warmup) .pk-card')) throw Error('未在戰鬥中');
        observer?.disconnect();
        return { quantiles, skipped, times: times.map(t => +t.toFixed(2)),
          ...(diagnostic && { origin, longFrames, warmup }) };
      }, diagnostic);
      await client.send('HeapProfiler.collectGarbage');
      const { usedSize } = await client.send('Runtime.getHeapUsage');
      if (errors.length) throw Error(errors.join('\n'));
      if (run || rounds === 1) samples.push({ ...result, retainedBytes: usedSize });
    }
  } catch (error) {
    console.error(errors.slice(0, 2), (await page.locator('body').innerText()).slice(-300));
    throw error;
  } finally {
    await page.close();
  }
  return { count, saveHash: createHash('sha256').update(save).digest('hex'), samples };
}

const browser = await chromium.launch();
try {
  const results = [];
  for (const count of diagnostic || process.argv.includes('--dense') ? [180] : [4, 180]) results.push(await sample(browser, count));
  console.log(JSON.stringify({ touch, seed, chromium: browser.version(), results,
    version: JSON.parse(readFileSync(resolve(root, 'build-info.json'), 'utf8')),
    build: createHash('sha256').update(readFileSync(resolve(root, 'index.html'))).digest('hex') }));
} finally {
  await browser.close();
}
