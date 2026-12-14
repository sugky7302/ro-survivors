import assert from 'node:assert/strict';
import { createBattleTestPlayer } from './battle-test-player.mjs';
import { launchChrome } from './cdp.mjs';

const url = 'http://127.0.0.1:' + Number(process.argv[2] ?? 4173);
const browser = await launchChrome({ width: 1280, height: 800 });
const captain = 'plaza-hud button[data-npc="captain"]';
const toggle = '[data-action="toggle-list"]';

/** 讀取實際捲動位置，避免只驗證元件保存的數值。 */
async function view() {
  return browser.evaluate(() => {
    const el = document.querySelector('ro-world-map .viewport');
    return [el.scrollLeft, el.scrollTop, el.scrollWidth, el.scrollHeight];
  });
}

/** 檢查底圖全部標記與展開入口，即使目前需要平移才能看見。 */
async function verifyTargets() {
  const conflicts = await browser.evaluate(() => {
    const targets = [...document.querySelectorAll('.terrain button')];
    const bounds = document.querySelector('.terrain').getBoundingClientRect();
    const errors = [];
    for (const [i, button] of targets.entries()) {
      const a = button.getBoundingClientRect();
      if (a.left < bounds.left || a.right > bounds.right || a.top < bounds.top || a.bottom > bounds.bottom) {
        errors.push(button.innerText);
      }
      for (const other of targets.slice(i + 1)) {
        const b = other.getBoundingClientRect();
        if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) {
          errors.push([button.innerText, other.innerText]);
        }
      }
    }
    return errors;
  });
  assert.deepEqual(conflicts, []);
}

/** 使用瀏覽器觸控輸入，測試原生平移與按鈕啟用。 */
async function touch(type, x, y) {
  await browser.send('Input.dispatchTouchEvent', {
    type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }],
  });
}

try {
  const id = await createBattleTestPlayer(browser, url);
  // 在暫時設定檔模擬舊檔已解鎖吉芬，保留哥布靈王座未解鎖的前置跳轉案例。
  await browser.evaluate(() => {
    const key = 'ro-survivors.characters.v1';
    const roster = JSON.parse(localStorage.getItem(key));
    roster[0].mvpsDefeated = ['high_orc'];
    roster[0].legacyStageGearAccess = ['geffen'];
    localStorage.setItem(key, JSON.stringify(roster));
  });
  await browser.goto(url + '/town?characterId=' + encodeURIComponent(id));
  await browser.wait('[data-npc-label="captain"]', { timeoutMs: 30000 });
  await browser.wait(async () => browser.evaluate(() => !document.querySelector('.town-loading')));
  if (!await browser.evaluate(selector => !!document.querySelector(selector), captain)) {
    await browser.keyDown('KeyD');
    try {
      await browser.wait(captain, { timeoutMs: 8000 });
    } finally {
      await browser.keyUp('KeyD');
    }
  }
  await browser.evaluate(() => performance.clearResourceTimings());
  await browser.click(captain);
  await browser.wait('ro-world-map .pin');
  await browser.wait(async () => browser.evaluate(() => document.querySelector('.map-tools img')?.naturalWidth > 0));
  await verifyTargets();
  if (process.argv[3]) await browser.screenshot(process.argv[3] + '-desktop.png');
  await browser.fill('ro-hunt-sources input', '2296');
  await browser.wait('[data-source="geffen"]');
  await browser.wait('[data-source="goblin_throne"]');
  await browser.click('[data-source="geffen"]');
  await browser.wait('[data-drop="4041"]');
  assert.ok(!await browser.visible('[data-drop="2502"]'));
  if (process.argv[3]) await browser.screenshot(process.argv[3] + '-sources.png');
  await browser.click('[data-action="depart"]');
  await browser.click('[data-level="hell6"]');
  for (const rule of ['bossUp', 'revenge', 'totem', 'caster']) {
    await browser.click('[data-rule="' + rule + '"]');
  }
  await browser.wait('ro-hunt-rewards p');
  assert.deepEqual(await browser.evaluate(() => [...document.querySelectorAll('.rewards strong')].map(el => el.innerText)),
    ['×3.00', '×3.50', '×2.50', '×3.00']);
  if (process.argv[3]) await browser.screenshot(process.argv[3] + '-rules.png');
  await browser.click('ro-difficulty-dialog [data-action="cancel"]');
  await browser.wait('ro-difficulty-dialog', { hidden: true });
  await browser.click('[data-location="goblin_camp"]');
  await browser.click('[data-entry="hunt_goblin_throne"]');
  await browser.wait('[data-drop="2502"]');
  await browser.wait('.previous');
  await browser.click('.previous');
  await browser.wait('[data-entry="hunt_goblin_camp"][aria-pressed="true"]');
  await browser.evaluate(() => document.querySelector('.viewport').focus());
  await browser.keyDown('Equal', '+');
  await browser.keyUp('Equal', '+');
  await browser.wait('.branches');
  await verifyTargets();
  await browser.click('.locate');
  await browser.wait(200);
  const saved = await view();
  await browser.click('[data-world="international"]');
  await browser.wait('[data-location="louyang"]');
  await browser.click('[data-world="midgard"]');
  await browser.wait('.branches');
  await browser.wait(200);
  assert.deepEqual(await view(), saved);
  await browser.click('ro-stage-select-dialog .ro-window-close');
  await browser.wait('ro-stage-select-dialog', { hidden: true });
  await browser.click(captain);
  await browser.wait('[data-entry="hunt_goblin_camp"][aria-pressed="true"]');
  await browser.wait(200);
  assert.deepEqual(await view(), saved);
  await browser.click(toggle);
  await browser.click('[data-stage="prontera"]');
  await browser.click(toggle);
  await browser.wait('[data-location="prontera_field"][aria-pressed="true"]');
  await browser.click('[data-action="depart"]');
  await browser.click('[data-level="hell6"]');
  await browser.wait('[data-level="hell6"][aria-pressed="true"]');
  assert.equal(await browser.evaluate(() => document.querySelectorAll('[data-level]').length), 9);
  assert.equal(await browser.evaluate(() => document.querySelector('.mult-badge b').innerText), '×2.50');
  if (process.argv[3]) await browser.screenshot(process.argv[3] + '-difficulty.png');
  await browser.click('ro-difficulty-dialog [data-action="cancel"]');
  await browser.wait('.branches');
  await browser.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await browser.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await browser.wait(300);
  await verifyTargets();
  await browser.click('.locate');
  await browser.wait(300);
  const before = await view();
  if (process.argv[3]) await browser.screenshot(process.argv[3] + '-mobile.png');
  const { x, y } = await browser.evaluate(() => {
    const rect = document.querySelector('.viewport').getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  });
  await touch('touchStart', x, y);
  for (let i = 1; i <= 6; i++) await touch('touchMove', x - 18 * i, y);
  // 手指停止後再放開，以免慣性捲動攔截下次點按。
  await browser.wait(250);
  await touch('touchEnd');
  await browser.wait(async () => (await view())[0] > before[0] + 30);
  const locate = await browser.evaluate(() => {
    const rect = document.querySelector('.locate').getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  });
  await browser.wait(500);
  await touch('touchStart', locate.x, locate.y);
  await touch('touchEnd');
  await browser.wait(500);
  const after = await view();
  assert.ok(Math.abs(after[0] - before[0]) < 3, JSON.stringify({ before, after, locate }));
  const urls = await browser.evaluate(() => performance.getEntriesByType('resource')
    .map(item => new URL(item.name).pathname).filter(path => path.includes('/maps/') && !path.includes('/prontera_plaza/')));
  assert.ok(urls.length, '預覽應有小地圖請求');
  assert.deepEqual(urls.filter(path => !path.endsWith('/minimap.png')), []);
  await browser.click('[data-action="depart"]');
  await browser.click('[data-level="nightmare"]');
  await browser.wait('[data-level="nightmare"][aria-pressed="true"]');
  if (process.argv[3]) await browser.screenshot(process.argv[3] + '-difficulty-mobile.png');
  await browser.click('ro-difficulty-dialog [data-action="cancel"]');
  console.log('世界地圖檢查通過，戰場目錄只要求小地圖。', [...new Set(urls)]);
} catch (error) {
  if (process.argv[3]) await browser.screenshot(process.argv[3] + '-failed.png');
  throw error;
} finally {
  await browser.close();
}
