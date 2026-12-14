import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadRuntime, configFor } from './battle-arena-baseline.mjs';

const { chromium } = createRequire(import.meta.url)(process.argv[2] || 'playwright');
const touch = process.argv.includes('--touch');
const root = resolve(import.meta.dirname, '../dist/ro-survivors-ng/browser');
const seed = 20261214;
const { character, stash } = configFor(loadRuntime(), 'prontera', seed);
const inventory = Array.from({ length: 1000 }, (_, index) => ({
  ...stash.inventory[0], uid: index ? 'fixture-' + index : stash.inventory[0].uid,
}));
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ hasTouch: touch, viewport: { width: touch ? 390 : 1200, height: 800 }, serviceWorkers: 'block' });
  page.setDefaultTimeout(10000);
  const client = await page.context().newCDPSession(page);
  // 使用獨立來源攔截本機正式建置，禁止樣本連線或接觸使用者的瀏覽器資料。
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    const file = resolve(root, '.' + (url.pathname === '/town' ? '/index.html' : url.pathname));
    if (url.origin !== 'http://localhost' || !file.startsWith(root + '/') || !existsSync(file)) return route.abort();
    return route.fulfill({ path: file });
  });
  await page.addInitScript(({ character, stash }) => {
    localStorage.setItem('ro-survivors.characters.v1', JSON.stringify([character]));
    localStorage.setItem('ro-survivors.selected-character.v1', character.id);
    localStorage.setItem('ro-survivors.account.v1', JSON.stringify(stash));
  }, { character, stash: { ...stash, inventory } });
  page.on('pageerror', error => console.error(error.message));
  await page.goto('http://localhost/town');
  await page.locator('#lobby-char').click();
  await page.locator('ro-character-panel [role=tab]').first().waitFor();
  const samples = [];
  for (let run = 0; run <= 5; run++) {
    const times = await page.evaluate(async () => {
      const tabs = [...document.querySelectorAll('ro-character-panel [role=tab]')];
      const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
      const times = [];
      for (let i = 0; i < 10; i++) {
        const before = await frame();
        tabs[i % 2 ? 0 : 1].click();
        await frame();
        const after = await frame();
        if (!!document.querySelector('ro-inv-tab') !== (i % 2 === 0)) throw Error('背包切換失敗');
        times.push(after - before);
      }
      return times;
    });
    await client.send('HeapProfiler.collectGarbage');
    const heap = await client.send('Runtime.getHeapUsage');
    if (run) samples.push({ times, retainedBytes: heap.usedSize });
  }
  console.log(JSON.stringify({ touch, version: JSON.parse(readFileSync(resolve(root, 'build-info.json'), 'utf8')),
    chromium: browser.version(), seed, size: inventory.length, samples }, null, 2));
} finally {
  await browser.close();
}
