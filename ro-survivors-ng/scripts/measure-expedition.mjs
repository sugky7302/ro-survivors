import { createRequire } from 'node:module';
import { cpus, platform, arch } from 'node:os';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { build } = require(require.resolve('esbuild', { paths: [require.resolve('@angular/build')] }));
const { chromium } = require(process.argv[2] || 'playwright');
const touch = process.argv.includes('--touch');
const scan = process.argv.includes('--scan');
const root = resolve(import.meta.dirname, '..');
const version = JSON.parse(readFileSync(resolve(root, 'dist/ro-survivors-ng/browser/build-info.json'), 'utf8'));
const seed = 20261214;
const frames = 60;
const names = process.argv.includes('--dense') ? ['dense600', 'dense705', 'dense810', 'cluster'] : ['opening', 'dense600', 'dense705', 'dense810', 'cluster', 'mvp', 'double', 'inventory', 'save'];
const bundle = await build({
  absWorkingDir: root, entryPoints: ['scripts/measure-expedition-browser.mjs'],
  bundle: true, write: false, minify: true, platform: 'browser', target: 'es2022',
  // 只在測量副本計數，不把診斷狀態寫進正式模擬器或快照。
  plugins: [{ name: 'collision-counter', setup: builder => {
    builder.onLoad({ filter: /battle-(projectiles|targeting)\.ts$/ }, ({ path }) => {
      let text = readFileSync(path, 'utf8');
      const projectiles = path.endsWith('battle-projectiles.ts');
      // 直接版只關閉格網及前 k 名捷徑，維持同一套技能、碰撞、選卡和存檔規則。
      if (scan) {
        const flag = projectiles ? " = 'auto'," : 'if (count > 0 && count <= 8';
        assert.equal(text.split(flag).length, 2);
        text = text.replace(flag, projectiles ? " = 'scan'," : 'if (false && count <= 8');
      }
      const marker = projectiles ? 'const m = candidates[j]!;' : 'for (const m of this.monsters) {\n    const reach';
      assert.equal(text.split(marker).length, 2);
      const counted = projectiles ? marker + 'globalThis.candidates++;' :
        marker.replace('const reach', 'globalThis.candidates++;const reach');
      return { contents: text.replace(marker, counted), loader: 'ts' };
    });
  } }],
});
const browser = await chromium.launch();
try {
  const viewport = { width: touch ? 390 : 1200, height: 800 };
  const page = await browser.newPage({ viewport, hasTouch: touch });
  const client = await page.context().newCDPSession(page);
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const results = {};
  for (const name of names) {
    const samples = [];
    for (let index = 0; index <= 5; index++) {
      const sample = await page.evaluate(input => globalThis.measure(input), { name, seed, frames });
      await client.send('HeapProfiler.collectGarbage');
      const heap = await client.send('Runtime.getHeapUsage');
      if (index) samples.push({ ...sample, retainedBytes: heap.usedSize });
    }
    for (const sample of samples) {
      assert.deepEqual(sample.events, samples[0].events, name);
      assert.equal(sample.candidates, samples[0].candidates, name);
    }
    results[name] = samples;
    console.error(name, samples[0].events);
  }
  console.log(JSON.stringify({
    version, touch, scan, bundleSha256: createHash('sha256').update(bundle.outputFiles[0].contents).digest('hex'),
    device: [platform(), arch(), cpus()[0].model], chromium: browser.version(), viewport, seed, frames, results,
  }, null, 2));
} finally {
  await browser.close();
}
