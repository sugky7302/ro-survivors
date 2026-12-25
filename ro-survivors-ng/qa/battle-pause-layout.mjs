import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createBattleTestPlayer } from './battle-test-player.mjs';
import { launchChrome } from './cdp.mjs';

const url = 'http://127.0.0.1:' + Number(process.argv[2] ?? 4173);
const output = process.argv[3];
const baseline = process.argv.includes('--baseline');
const viewports = [[390, 844], [360, 800], [844, 390], [1340, 1559], [1280, 800], [1440, 900]];
const pauseButton = '.tc-pause';
const items = '[data-battle-panel="items"]';
const drawer = '#battle-hud-drawer';

/** 在直向手機版驗證抽屜操作、回焦與其他抽屜的標題。 */
async function verifyDrawers(cdp) {
  for (const close of [
    () => cdp.click(items),
    () => cdp.click('battle-arena-canvas canvas'),
    () => cdp.pressKey('Escape'),
  ]) {
    await cdp.click(items);
    await cdp.wait(`${drawer}[aria-label="局內道具"] #run-stats-btn`);
    assert.equal(await cdp.visible(`${drawer} > header`), false);
    assert.equal(await cdp.visible(`${items}[aria-expanded="true"]`), true);
    await cdp.evaluate(() => document.querySelector('#run-stats-btn').focus());
    await close();
    await cdp.wait(drawer, { hidden: true });
    assert.ok(await cdp.evaluate(selector => document.activeElement.matches(selector), `${items}[aria-expanded="false"]`));
    assert.equal(await cdp.visible('pause-summary .pause-btns'), false);
  }
  for (const panel of ['map', 'damage', 'status', 'quest', 'stats', 'chat']) {
    await cdp.click(`[data-battle-panel="${panel}"]`);
    await cdp.wait(`${drawer} .hud-drawer-title`);
    await cdp.click(`${drawer} .ro-window-close`);
    await cdp.wait(drawer, { hidden: true });
  }
  console.log('道具抽屜三種關閉方式、回焦及其他抽屜標題通過。');
}

/** 回傳視窗座標與實際縮放率，讓呼叫者以未縮放 CSS px 比對。 */
function readGeometry() {
  const pause = document.querySelector('.tc-pause');
  const layout = pause.closest('.hud-top').querySelector('.hud-top-layout');
  const profile = layout.querySelector('.basic-info-row');
  const compact = !!pause.closest('.hud-compact');
  const zoom = pause.currentCSSZoom;
  const layoutRect = layout.getBoundingClientRect();
  const layoutStyle = getComputedStyle(layout);
  const panelStyle = getComputedStyle(layout, '::before');
  /** 以可序列化的視窗座標記錄元素邊界。 */
  const box = element => element.getBoundingClientRect().toJSON();
  const button = box(pause);
  const panel = compact ? {
    x: layoutRect.x + parseFloat(layoutStyle.paddingLeft) * zoom,
    y: layoutRect.y + parseFloat(layoutStyle.paddingTop) * zoom,
    width: (parseFloat(panelStyle.width) + parseFloat(panelStyle.borderLeftWidth) + parseFloat(panelStyle.borderRightWidth)) * zoom,
    height: parseFloat(layoutStyle.gridTemplateRows) * zoom,
  } : box(profile);
  const timer = box(layout.querySelector('#timer-box') ?? profile);
  const leftBar = box(pause.querySelector('rect:first-child'));
  const rightBar = box(pause.querySelector('rect:last-child'));
  /** 取得垂直中心，供不同高度的元素比較。 */
  const centerY = ({ y, height }) => y + height / 2;
  const drawerElement = document.querySelector('#battle-hud-drawer');
  return {
    compact, zoom, panel, timer, button,
    panelDeltaY: (centerY(button) - centerY(panel)) / zoom,
    timerDeltaY: (centerY(button) - centerY(timer)) / zoom,
    iconDeltaX: ((leftBar.left + rightBar.right) / 2 - button.left - button.width / 2) / zoom,
    iconDeltaY: ((leftBar.top + rightBar.bottom) / 2 - centerY(button)) / zoom,
    padding: compact ? {
      top: (button.top - panel.y) / zoom,
      right: (panel.x + panel.width - button.right) / zoom,
      bottom: (panel.y + panel.height - button.bottom) / zoom,
    } : null,
    details: Object.fromEntries(['.hud-portrait', '.bar.hp', '.hud-exp', '#chest-cost']
      .map(selector => [selector, box(pause.closest('.hud').querySelector(selector))])),
    drawer: drawerElement ? { ...box(drawerElement), header: !!drawerElement.querySelector('.hud-drawer-title') } : null,
  };
}

const cdp = await launchChrome({ width: 390, height: 844 });
const results = {};

try {
  const id = await createBattleTestPlayer(cdp, url);
  await cdp.goto(`${url}/battle?characterId=${encodeURIComponent(id)}&stageId=prontera`);
  await cdp.wait('#hud-portrait', { timeoutMs: 45_000 });
  await cdp.wait(pauseButton);
  await cdp.evaluate(() => {
    const page = window.ng.getComponent(document.querySelector('app-battle'));
    const build = page.buildHudView.bind(page);
    // 只調整測試瀏覽器中的 HUD 資料。戰場、輸入與元件仍沿用正式路徑。
    page.buildHudView = state => ({ ...build(state), hp: 15, maxHp: 100, shield: 25, chestCost: 9999 });
  });
  await cdp.wait('.bar.hp.low [data-testid="hud-shield"]');
  await cdp.wait(() => cdp.evaluate(() => document.querySelector('#chest-cost')?.textContent.includes('9999')));

  for (const [width, height] of viewports) {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    const tall = width >= 821 && height > width;
    const compact = tall || width <= 820 || (width <= 1024 && height <= 520);
    const landscape = compact && width > height;
    await cdp.wait(() => cdp.evaluate((width, height, compact, tall, landscape) =>
      innerWidth === width && innerHeight === height &&
      document.querySelector('#hud').classList.contains('hud-compact') === compact &&
      document.querySelector('#hud').classList.contains('hud-tall') === tall &&
      document.querySelector('#hud').classList.contains('hud-landscape') === landscape,
    width, height, compact, tall, landscape));
    if (output && compact) {
      await cdp.click(items);
      await cdp.wait(drawer);
    }

    const size = `${width}x${height}`;
    const geometry = await cdp.evaluate(readGeometry);
    results[size] = geometry;
    if (!baseline) {
      const deltaY = geometry.panelDeltaY;
      assert.ok(Math.abs(deltaY) <= 0.5, `${size} 暫停按鈕垂直偏移 ${deltaY} CSS px`);
      assert.ok(Math.abs(geometry.iconDeltaX) <= 0.5 && Math.abs(geometry.iconDeltaY) <= 0.5,
        `${size} 暫停圖示偏移 ${geometry.iconDeltaX}, ${geometry.iconDeltaY} CSS px`);
      const minSize = compact ? 44 : 46;
      assert.ok(geometry.button.width / geometry.zoom >= minSize - 0.05 &&
        geometry.button.height / geometry.zoom >= minSize - 0.05, `${size} 暫停按鈕點按範圍縮小`);
    }
    console.log(size, JSON.stringify({
      panelDeltaY: geometry.panelDeltaY, timerDeltaY: geometry.timerDeltaY,
      iconDeltaX: geometry.iconDeltaX, iconDeltaY: geometry.iconDeltaY, padding: geometry.padding,
    }));
    if (output) {
      await cdp.screenshot(join(output, `${baseline ? 'before' : 'after'}-${size}.png`));
      if (compact) {
        await cdp.click(items);
        await cdp.wait(drawer, { hidden: true });
      }
    }
    if (!baseline && width === 390) await verifyDrawers(cdp);
  }

  if (output) {
    await writeFile(join(output, `${baseline ? 'before' : 'after'}-measurements.json`), JSON.stringify(results, null, 2) + '\n');
  }
} finally {
  await cdp.close();
}
