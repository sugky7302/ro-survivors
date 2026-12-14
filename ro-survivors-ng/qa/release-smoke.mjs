import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { createBattleTestPlayer } from './battle-test-player.mjs';
import { launchChrome } from './cdp.mjs';

const current = path.resolve(process.argv[2] ?? 'release');
const previous = process.argv[3] && path.resolve(process.argv[3]);
const timeout = { timeoutMs: 45000 };
let server;
let cdp;

/** 只掛載指定網站的實體目錄。升版使用同一個連接埠，確保瀏覽器沿用同一個來源。 */
async function serve(root, port = 0) {
  for (const file of fs.readdirSync(root, { recursive: true, withFileTypes: true })) {
    assert.ok(file.isFile() || file.isDirectory(), file.name);
  }
  server = spawn('python3', [path.join(import.meta.dirname, 'serve.py'), root, String(port),
    '--assets-dir', path.join(root, 'assets'), '--personal-cosmetics-dir', path.join(root, 'assets/personal-cosmetics')],
    { stdio: ['ignore', 'pipe', 'inherit'] });
  const lines = createInterface({ input: server.stdout });
  const [ready] = await Promise.race([once(lines, 'line'), once(server, 'exit')]);
  assert.match(ready, /^READY http:\/\/127\.0\.0\.1:/);
  return Number(new URL(ready.slice(6)).port);
}

/** 等候伺服器結束後才驗證離線載入，避免瀏覽器或 Worker 仍能取得網路回應。 */
async function stop() {
  if (!server || server.exitCode !== null || server.signalCode !== null) return;
  const closed = once(server, 'exit');
  server.kill();
  await closed;
}

/** 核對各深層路由與靜態檔的回應，拒絕以 SPA 首頁掩蓋缺檔。 */
async function checkRoutes(port) {
  const origin = 'http://127.0.0.1:' + port;
  const html = fs.readFileSync(path.join(current, 'index.html'), 'utf8');
  for (const route of ['', 'characters', 'town', 'training-ground', 'battle', 'talents', 'credits', 'legal']) {
    const response = await fetch(origin + '/' + route);
    assert.equal(response.status, 200, route);
    assert.equal(await response.text(), html, route);
  }
  for (const name of ['missing.js', 'assets/missing.png', 'locales/missing.json']) {
    assert.equal((await fetch(origin + '/' + name)).status, 404);
  }
  console.log('八條路由與缺檔回應通過。');
}

/** 同時核對畫面版號以及實際控制頁面的 Worker，避免只驗證新檔案已經存在。 */
async function checkVersion(root) {
  const info = JSON.parse(fs.readFileSync(path.join(root, 'build-info.json'), 'utf8'));
  const version = 'v' + info.version + ' · ' + info.commit;
  const hash = createHash('sha256').update(fs.readFileSync(path.join(root, 'index.html')))
    .update(fs.readFileSync(path.join(root, 'sw.js'))).digest('hex').slice(0, 24);
  await cdp.wait(() => cdp.evaluate((text, expected) => {
    const worker = navigator.serviceWorker.controller;
    return worker && new URL(worker.scriptURL).searchParams.get('v') === expected &&
      document.querySelector('#sp-version')?.textContent.trim() === text;
  }, version, hash), { ...timeout, label: '切換至 ' + version });
  const caches = await cdp.evaluate(async () => window.caches.keys());
  const shells = caches.filter(name => name.includes('-shell-'));
  assert.equal(shells.length, 1);
  assert.ok(shells[0].endsWith(hash));
  console.log(version, 'Worker', hash);
}

/** 在瀏覽器讀取五個語系、素材索引及四類造型，逐一解碼代表圖集與標題背景。 */
async function checkContent() {
  const result = await cdp.evaluate(async () => {
    /** 拒絕伺服器回傳的錯誤頁和不合法的 JSON。 */
    async function json(file) {
      const response = await fetch(file);
      if (!response.ok) throw new Error(file);
      return response.json();
    }
    /** 使用瀏覽器的圖片解碼器確認回應內容可顯示。 */
    async function decode(file) {
      const image = new Image();
      image.src = file;
      await image.decode();
    }
    const files = Object.values(await json('/locales/index.json')).flat();
    for (const locale of ['zh-tw', 'en-us', 'ja-jp', 'es-es', 'pt-br']) {
      await Promise.all(files.map(file => json('/locales/' + locale + '/' + file)));
    }
    const manifest = await json('/assets/manifest.json');
    const sprite = await json('/assets/' + manifest.sprites.poring);
    await decode('/assets/sprites/' + sprite.image);
    await decode('/splash/geffen.jpg');
    const catalog = await json('/assets/personal-cosmetics/catalog.json');
    const counts = {};
    for (const kind of ['outfit', 'hair', 'headwear', 'robe']) {
      counts[kind] = catalog[kind].length;
      let part = catalog[kind][0].parts;
      while (part && !part.json) part = Object.values(part)[0];
      const data = await json('/assets/' + part.json);
      await decode(new URL(data.sheet, location.origin + '/assets/' + part.json).href);
    }
    return { locales: 5 * files.length, counts };
  });
  assert.ok(result.locales > 0 && Object.values(result.counts).every(n => n > 0));
  console.log('內容驗證通過', result);
  return result;
}

/** 在同一個隔離來源由 M5 實際存檔，再用新版續玩，避免把新建單局誤認為相容。 */
async function checkBattle(origin, prior) {
  const id = prior?.id ?? await createBattleTestPlayer(cdp, origin);
  const key = 'ro-survivors.run.v1.' + id;
  const query = new URLSearchParams({ characterId: id, stageId: 'prontera' });
  if (prior) query.set('resume', '1');
  await cdp.goto(origin + '/battle?' + query);
  await cdp.wait('[data-testid="hud-name"]', timeout);
  if (prior) {
    await cdp.wait(() => cdp.evaluate((key, time) => {
      const saved = JSON.parse(localStorage.getItem(key));
      return saved?.time >= time + 9.999;
    }, key, prior.time), { timeoutMs: 60000 });
  } else {
    await cdp.wait(1200);
  }
  await cdp.pressKey('Escape');
  const exit = 'pause-summary .pause-btns button:nth-of-type(3)';
  await cdp.wait(exit, timeout);
  await cdp.click(exit);
  await cdp.wait('app-town canvas.town-canvas', timeout);
  const saved = await cdp.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
  assert.ok(saved.runId && saved.stage === 'prontera' && saved.time > 0);
  assert.equal(saved.hunt, undefined);
  if (prior) {
    assert.equal(saved.runId, prior.runId);
    assert.ok(saved.time >= prior.time + 9.999);
    assert.deepEqual(saved.difficulty, prior.difficulty);
    console.log('M5 未完成單局沿用角色、單局識別與難度，遊戲秒數', prior.time, saved.time);
  }
  await cdp.goto(origin + '/');
  await checkVersion(prior ? current : previous);
  return { id, runId: saved.runId, time: saved.time, difficulty: saved.difficulty };
}

/** 在有網路及停服後都用圖片解碼確認新世界地圖和區域小地圖可讀。 */
async function checkMaps() {
  await cdp.evaluate(async () => {
    for (const path of ['/world/midgard.jpg', '/assets/stages/louyang.jpg', '/expansion/maps/prt_maze02/minimap.png']) {
      const response = await fetch(path);
      if (!response.ok) throw Error(path);
      const bitmap = await createImageBitmap(await response.blob());
      bitmap.close();
    }
  });
}

try {
  const port = await serve(previous || current);
  cdp = await launchChrome({ releasePort: port });
  const origin = 'http://release.localhost:' + port;
  await cdp.goto(origin + '/');
  await checkVersion(previous || current);
  if (previous) {
    await checkContent();
    const legacy = process.argv.includes('--m5') ? await checkBattle(origin) : null;
    await stop();
    await serve(current, port);
    await cdp.evaluate(() => { window.dispatchEvent(new Event('online')); });
    // 同版修訂會自動接管，不同版號則要由玩家確認。
    const version = await cdp.evaluate(() => new URL(navigator.serviceWorker.controller.scriptURL).searchParams.get('release'));
    const info = JSON.parse(fs.readFileSync(path.join(current, 'build-info.json'), 'utf8'));
    if (version !== info.version) {
      const button = '.pwa-actions button[variant="primary"]';
      await cdp.wait(button, timeout);
      await cdp.click(button);
    }
    await checkVersion(current);
    if (legacy) await checkBattle(origin, legacy);
  }
  await checkRoutes(port);
  const online = await checkContent();
  await checkMaps();
  await stop();
  await cdp.goto(origin + '/legal');
  await cdp.wait('app-legal-page app-legal-notice', timeout);
  await cdp.goto(origin + '/');
  await checkVersion(current);
  assert.deepEqual(await checkContent(), online);
  await checkMaps();
  assert.deepEqual(cdp.blockedRequests, []);
  assert.ok(!cdp.consoleErrors.some(error => error.source === 'exception'));
  console.log('停服後重新開啟法律頁、首頁、語系、地圖與已快取造型通過。');
} catch (error) {
  if (cdp) console.error(cdp.blockedRequests.slice(-3), cdp.consoleErrors.slice(-5));
  throw error;
} finally {
  await stop();
  await cdp?.close();
}
