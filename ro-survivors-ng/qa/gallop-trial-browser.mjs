import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, rename } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [development, production, productionFiles, artifacts] = process.argv.slice(2);
assert.ok(development && production && productionFiles, '請帶入開發網址、正式網址及正式版檔案目錄。');
const url = '/training-ground?gallop=1';
const videoDir = artifacts ? await mkdtemp(join(tmpdir(), 'ro-gallop-video-')) : undefined;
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

/** 進入開發試玩、選擇模式並等到戰場與模擬器完成初始化。 */
async function begin(page, mode) {
  await page.goto(new URL(url, development).href, { waitUntil: 'domcontentloaded' });
  await page.locator(`[data-mode="${mode}"]`).click();
  if (mode === 'choose') await page.locator('[data-mode="on"]').click();
  await page.waitForFunction(() => {
    const host = document.querySelector('ro-gallop-trial');
    const component = window.ng?.getComponent(host);
    return component?.visible() && component.host.session()?.input;
  });
}

/** 結束並讀取畫面上的實際結算數字。 */
async function finish(page) {
  await page.getByRole('button', { name: '結束本局' }).click();
  await page.locator('#gallop-report').waitFor({ state: 'visible' });
  return page.locator('dl dd').allTextContents();
}

/** 在開發版驗證開關、獨立存檔與真實鍵盤位移，並選擇性擷取試玩畫面。 */
async function verifyDevelopment(browser, size, mode, filename, video = false) {
  const context = await browser.newContext({
    viewport: size, locale: 'zh-TW', reducedMotion: size.width === 390 ? 'reduce' : 'no-preference',
    ...(size.width === 390 && { isMobile: true, hasTouch: true, deviceScaleFactor: 1 }),
    ...(video && { recordVideo: { dir: videoDir, size: { width: 1440, height: 900 } } }),
  });
  try {
    await context.addInitScript(auditProgress);
    const page = await context.newPage();
    await begin(page, mode);
    const startedAt = Date.now();
    const touch = size.width === 390 ? await context.newCDPSession(page) : undefined;
    if (touch) {
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 95, y: 650 }] });
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 155, y: 650 }] });
    } else {
      await page.keyboard.down('d');
    }
    if (mode === 'off') {
      await page.waitForFunction(() => {
        const { trial } = window.ng.getComponent(document.querySelector('ro-gallop-trial'));
        return trial.read().movementRatio > 0.7;
      });
      await page.keyboard.up('d');
      assert.deepEqual((await finish(page)).slice(1), ['0', '0', '0.0', '0']);
    } else {
      await page.locator('.speed-marker[data-state="ready"]').waitFor({ state: 'visible' });
      if (artifacts && !video) await page.screenshot({ path: join(artifacts, filename) });
      if (video) {
        await page.evaluate(() => {
          const component = window.ng.getComponent(document.querySelector('ro-gallop-trial'));
          const { simulator } = component.host.session();
          // 固定拍攝目標和出手時點，位移、命中與畫面仍由遊戲處理。
          const speed = Math.hypot(simulator.playerVx, simulator.playerVy);
          for (const distance of [90, 160]) {
            simulator.spawnTestMonster({
              defId: 'goblin_1', bornAtSec: -10, hp: 500, statuses: { stunMs: 8000 },
              x: simulator.playerX + distance * simulator.playerVx / speed,
              y: simulator.playerY + distance * simulator.playerVy / speed,
            });
          }
          const slot = simulator.skills.find(skill => skill.id === 'pierce');
          slot.phases = { id: 'pierce', castMs: 0, actionMs: 0, cooldownMs: 0, retryMs: 0 };
        });
        await page.locator('.pierce-beam').waitFor({ state: 'visible' });
        if (artifacts) await page.screenshot({ path: join(artifacts, filename) });
        await page.locator('.speed-marker[data-state="ready"]').waitFor({ state: 'visible' });
      }
      if (touch) await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      else await page.keyboard.up('d');
      await page.locator('.speed-marker[data-state="extinguished"]').waitFor({ state: 'visible' });
      if (video) await page.waitForTimeout(Math.max(0, 18_000 - (Date.now() - startedAt)));
      const result = await finish(page);
      assert.ok(Number(result[1]) >= 1 && Number(result[4]) >= 1, JSON.stringify(result));
      if (video) assert.ok(Number(result[2]) >= 1 && Number(result[3]) >= 1, JSON.stringify(result));
    }
    await page.getByRole('button', { name: '選擇下一局' }).click();
    assert.equal(await page.locator('[data-mode="choose"]').isVisible(), true);
    assert.deepEqual(await page.evaluate(() => globalThis.gallopSaveAccess), []);
    if (video) {
      await page.close();
      await context.close();
      await rename(await page.video().path(), join(artifacts, 'gallop-source.webm'));
    }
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
  await verifyDevelopment(browser, { width: 1440, height: 900 }, 'on', 'desktop-1440x900.png', Boolean(artifacts));
  await verifyDevelopment(browser, { width: 390, height: 844 }, 'choose', 'mobile-390x844.png');
  await verifyDevelopment(browser, { width: 1340, height: 1559 }, 'on', 'tall-1340x1559.png');
  await verifyDevelopment(browser, { width: 1040, height: 740 }, 'off');
  console.log('正式建置無試玩入口，開、關、由玩家選的結算均通過，未讀寫正式存檔或自動備份。');
} finally {
  await browser.close();
}
