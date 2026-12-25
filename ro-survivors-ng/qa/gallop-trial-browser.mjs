import assert from 'node:assert/strict';
import { mkdir, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [development, production, productionFiles, artifacts] = process.argv.slice(2);
assert.ok(development && production && productionFiles, '請帶入開發網址、正式網址及正式版檔案目錄。');
const url = '/training-ground?gallop=1';
if (artifacts) await mkdir(artifacts, { recursive: true });

/** 在隔離瀏覽器內加入存檔哨兵，記錄對正式進度與自動備份的任何存取。 */
function auditProgress() {
  const keys = [
    'ro-survivors.characters.v1', 'ro-survivors.account.v1', 'ro-survivors.pets.v1',
    'ro-survivors.cosmetics.v1', 'ro-survivors.achievements.v1', 'ro-survivors.run.v1.owner',
  ];
  for (const key of keys) localStorage.setItem(key, 'gallop-save-sentinel');
  const access = [];
  for (const method of ['getItem', 'setItem', 'removeItem', 'key', 'clear']) {
    const native = Storage.prototype[method];
    Storage.prototype[method] = function (...args) {
      if (method === 'key' || method === 'clear' || /^ro-survivors\./.test(String(args[0]))) {
        access.push([method, ...args]);
      }
      return native.apply(this, args);
    };
  }
  const open = IDBFactory.prototype.open;
  IDBFactory.prototype.open = function (name, ...args) {
    access.push(['indexedDB.open', name]);
    return open.call(this, name, ...args);
  };
  Object.defineProperty(window, 'showDirectoryPicker', {
    configurable: true,
    value: () => { throw Error('試玩不得開啟備份目錄'); },
  });
  globalThis.gallopSaveAccess = access;
}

/** 擷取當前狀態，並確認主要控制項沒有被上層面板擋住。 */
async function capture(page, size, phase, selector) {
  const target = page.locator(selector);
  await target.waitFor({ state: 'visible' });
  await target.click({ trial: true });
  if (artifacts) await page.screenshot({ path: join(artifacts, `hud-${size.width}x${size.height}-${phase}.png`) });
}

/** 在五種視窗驗證同一套戰鬥 HUD、暫停、結算、觸控與存檔隔離。 */
async function verifyDevelopment(browser, size, mode) {
  const touchInput = size.width <= 844;
  const context = await browser.newContext({
    viewport: size, locale: 'zh-TW', reducedMotion: size.width === 390 ? 'reduce' : 'no-preference',
    ...(touchInput && { isMobile: true, hasTouch: true, deviceScaleFactor: 1 }),
  });
  try {
    await context.addInitScript(auditProgress);
    const page = await context.newPage();
    await page.goto(new URL(url, development).href, { waitUntil: 'domcontentloaded' });
    await capture(page, size, 'setup', `[data-mode="${mode}"]`);
    await page.locator(`[data-mode="${mode}"]`).click();
    if (mode === 'choose') await page.locator('[data-mode="on"]').click();
    await page.waitForFunction(() => {
      const host = document.querySelector('ro-gallop-trial');
      const component = host && window.ng?.getComponent(host);
      return component?.visible() && component.host.session()?.input;
    });
    await page.locator('#hud-portrait').waitFor({ state: 'visible' });
    for (const id of ['hud-hp', 'hud-exp']) {
      await page.getByTestId(id).waitFor({ state: 'visible' });
    }
    assert.match(await page.locator('#timer').innerText(), /^01:[0-3][0-9]$/);
    assert.equal(await page.locator('[data-testid="hud-bank"], [data-battle-panel="chat"], [data-battle-panel="quest"]').count(), 0);
    const touch = touchInput ? await context.newCDPSession(page) : undefined;
    if (touch) {
      const y = Math.floor(size.height * 0.54);
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 95, y }] });
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 155, y }] });
    } else {
      await page.keyboard.down('d');
    }
    if (mode === 'off') {
      await page.waitForFunction(() => window.ng.getComponent(document.querySelector('ro-gallop-trial')).trial.read().movementRatio > 0.6);
    } else {
      await page.locator('.speed-marker[data-state="ready"]').waitFor({ state: 'visible' });
    }
    await capture(page, size, 'running', '.tc-pause');
    if (touch) await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    else await page.keyboard.up('d');
    if (mode !== 'off') await page.locator('.speed-marker[data-state="extinguished"]').waitFor({ state: 'visible' });

    if (size.width <= 844 || size.height > size.width) {
      for (const panel of ['map', 'damage', 'status', 'stats', 'items']) {
        await page.locator(`[data-battle-panel="${panel}"]`).click();
        await page.locator('#battle-hud-drawer').waitFor({ state: 'visible' });
        await page.locator(`[data-battle-panel="${panel}"]`).click();
        await page.locator('#battle-hud-drawer').waitFor({ state: 'hidden' });
      }
    } else {
      for (const [key, panel] of [['c', 'battle-stat-window'], ['k', 'dps-meter']]) {
        await page.keyboard.press(key);
        await page.locator(panel).waitFor({ state: 'visible' });
        await page.keyboard.press(key);
        await page.locator(panel).waitFor({ state: 'hidden' });
      }
    }
    await page.locator('.tc-pause').click();
    await capture(page, size, 'paused', '.pause-actions button:last-child');
    const remaining = await page.locator('#timer').innerText();
    await page.waitForTimeout(1050);
    assert.equal(await page.locator('#timer').innerText(), remaining);
    await page.getByRole('button', { name: '繼續' }).click();
    await page.locator('.tc-pause').click();
    await page.getByRole('button', { name: '結束本局' }).click();
    await capture(page, size, 'result', '#gallop-report + .actions button');
    const result = await page.locator('#gallop-report dd').allTextContents();
    if (mode === 'off') assert.deepEqual(result.slice(1), ['0', '0', '0.0', '0']);
    else assert.ok(Number(result[1]) >= 1 && Number(result[4]) >= 1, JSON.stringify(result));
    await page.getByRole('button', { name: '選擇下一局' }).click();
    await page.locator('[data-mode="choose"]').waitFor({ state: 'visible' });
    assert.deepEqual(await page.evaluate(() => globalThis.gallopSaveAccess), []);
    console.log(`${size.width}×${size.height} ${mode} 通過`);
  } finally {
    await context.close();
  }
}

/** 檢查正式輸出沒有試玩模組，並以瀏覽器確認網址走一般訓練場流程。 */
async function verifyProduction(browser) {
  for (const filename of await readdir(productionFiles)) {
    if (!filename.endsWith('.js')) continue;
    const script = await readFile(join(productionFiles, filename), 'utf8');
    assert.doesNotMatch(script, /ro-gallop-trial|gallop-trial-config|training\.gallop\.title/);
  }
  const context = await browser.newContext({ serviceWorkers: 'block' });
  try {
    const page = await context.newPage();
    await page.goto(new URL(url, production).href, { waitUntil: 'domcontentloaded' });
    await page.waitForURL('**/characters');
    assert.equal(await page.locator('[data-mode]').count(), 0);
  } finally {
    await context.close();
  }
}

const browser = await chromium.launch({
  channel: process.env.GALLOP_CHROMIUM_CHANNEL || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  await verifyProduction(browser);
  for (const [width, height, mode] of [
    [1440, 900, 'on'], [390, 844, 'choose'], [360, 800, 'off'],
    [844, 390, 'on'], [1340, 1559, 'on'],
  ]) {
    await verifyDevelopment(browser, { width, height }, mode);
  }
  console.log('正式建置無試玩入口，開、關、由玩家選的結算均通過，未讀寫正式存檔或自動備份。');
} finally {
  await browser.close();
}
