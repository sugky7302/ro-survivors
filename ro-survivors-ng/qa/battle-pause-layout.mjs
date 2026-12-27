import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createBattleTestPlayer } from './battle-test-player.mjs';
import { launchChrome } from './cdp.mjs';

const url = 'http://127.0.0.1:' + Number(process.argv[2] ?? 4173);
const output = process.argv[3];
const baseline = process.argv.includes('--baseline');
const viewports = [
  { width: 1440, height: 900, capture: true },
  { width: 1920, height: 1080, capture: true },
  { width: 1280, height: 800, touch: true },
  { width: 1340, height: 1559, capture: true },
  { width: 390, height: 844, touch: true, capture: true },
  { width: 360, height: 800, touch: true },
  { width: 844, height: 390, touch: true, capture: true },
  { width: 844, height: 390 },
  { width: 1100, height: 1100 },
];
const pauseButton = '.tc-pause';
const pauseMenu = 'pause-summary .pause-btns';
const menu = '.hud-menu-toggle';
const items = '[data-battle-panel="items"]';
const drawer = '#battle-hud-drawer';

/** 在直向手機版驗證抽屜操作、回焦與其他抽屜的標題。 */
async function verifyDrawers(cdp) {
  for (const close of [
    () => cdp.click(menu),
    () => cdp.click('battle-arena-canvas canvas'),
    () => cdp.pressKey('Escape'),
  ]) {
    await cdp.click(menu);
    await cdp.click(items);
    await cdp.wait(`${drawer}[aria-label="局內道具"] #run-stats-btn`);
    assert.equal(await cdp.visible(`${drawer} > header`), false);
    assert.equal(await cdp.visible('.hud-menu'), false);
    await cdp.evaluate(() => document.querySelector('#run-stats-btn').focus());
    await close();
    await cdp.wait(drawer, { hidden: true });
    assert.ok(await cdp.evaluate(selector => document.activeElement.matches(selector), menu));
    if (await cdp.visible('.hud-menu')) await cdp.click(menu);
    assert.equal(await cdp.visible(pauseMenu), false);
  }
  for (const panel of ['map', 'damage', 'status', 'quest', 'stats', 'chat']) {
    if (panel !== 'map') await cdp.click(menu);
    await cdp.click(`[data-battle-panel="${panel}"]`);
    await cdp.wait(`${drawer} .hud-drawer-title`);
    if (panel === 'damage') await cdp.pressKey('Escape');
    else await cdp.click(`${drawer} .ro-window-close`);
    await cdp.wait(drawer, { hidden: true });
    assert.equal(await cdp.visible(pauseMenu), false);
  }
  console.log('道具抽屜三種關閉方式、回焦及其他抽屜標題通過。');
}

/** 確認暫停層消失後，戰鬥計時會再次推進。 */
async function verifyPauseRoundTrip(cdp, open, pausedImage) {
  /** 讀取固定格式的戰鬥計時，避免比對受語系影響。 */
  const readTimer = () => cdp.evaluate(() => document.querySelector('#timer').dateTime);
  await open();
  await cdp.wait(pauseMenu);
  const pausedAt = await readTimer();
  if (pausedImage) await cdp.screenshot(pausedImage);
  await cdp.pressKey('Escape');
  await cdp.wait(pauseMenu, { hidden: true });
  await cdp.wait(async () => await readTimer() !== pausedAt);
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

const cdp = await launchChrome({ width: 1440, height: 900 });
const results = {};

try {
  const id = await createBattleTestPlayer(cdp, url);
  await cdp.goto(`${url}/battle?characterId=${encodeURIComponent(id)}&stageId=prontera`);
  await cdp.wait('#hud-portrait', { timeoutMs: 45_000 });
  for (const { width, height, touch = false, capture } of viewports) {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: touch });
    const tall = width >= 821 && height > width;
    const compact = tall || width <= 820 || (width <= 1024 && height <= 520);
    const landscape = compact && width > height;
    await cdp.wait(() => cdp.evaluate((width, height, compact, tall, landscape) =>
      innerWidth === width && innerHeight === height &&
      document.querySelector('#hud').classList.contains('hud-compact') === compact &&
      document.querySelector('#hud').classList.contains('hud-tall') === tall &&
      document.querySelector('#hud').classList.contains('hud-landscape') === landscape,
    width, height, compact, tall, landscape));
    const size = `${width}x${height}`;
    const caseName = `${size}-${touch ? 'touch' : 'mouse'}`;
    const mouse = await cdp.evaluate(() => matchMedia('(hover: hover) and (pointer: fine)').matches);
    assert.equal(mouse, !touch, `${caseName} 的瀏覽器輸入類型`);
    const visible = baseline || compact || width <= height || touch;
    await cdp.wait(pauseButton, { hidden: !visible });
    if (output && capture) {
      await cdp.screenshot(join(output, `${baseline ? 'before' : 'pause'}-${size}-running.png`));
    }
    if (!visible) {
      await verifyPauseRoundTrip(cdp, () => cdp.pressKey('Escape'),
        output && capture ? join(output, `pause-${size}-menu.png`) : undefined);
      console.log(`${caseName} 隱藏暫停鈕，Escape 開關選單與恢復計時通過。`);
      continue;
    }

    const geometry = await cdp.evaluate(readGeometry);
    results[caseName] = geometry;
    if (!baseline) {
      const deltaY = geometry.panelDeltaY;
      assert.ok(Math.abs(deltaY) <= 0.5, `${size} 暫停按鈕垂直偏移 ${deltaY} CSS px`);
      assert.ok(Math.abs(geometry.iconDeltaX) <= 0.5 && Math.abs(geometry.iconDeltaY) <= 0.5,
        `${size} 暫停圖示偏移 ${geometry.iconDeltaX}, ${geometry.iconDeltaY} CSS px`);
      const minSize = compact ? 44 : 46;
      assert.ok(geometry.button.width / geometry.zoom >= minSize - 0.05 &&
        geometry.button.height / geometry.zoom >= minSize - 0.05, `${size} 暫停按鈕點按範圍縮小`);
    }
    console.log(caseName, JSON.stringify({
      panelDeltaY: geometry.panelDeltaY, timerDeltaY: geometry.timerDeltaY,
      iconDeltaX: geometry.iconDeltaX, iconDeltaY: geometry.iconDeltaY, padding: geometry.padding,
    }));
    if (!baseline && width === 390) {
      await verifyDrawers(cdp);
      await verifyPauseRoundTrip(cdp, async () => {
        const x = geometry.button.x + geometry.button.width / 2;
        const y = geometry.button.y + geometry.button.height / 2;
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      });
    }
  }

  if (output) {
    await writeFile(join(output, `${baseline ? 'before' : 'after'}-measurements.json`), JSON.stringify(results, null, 2) + '\n');
  }
} finally {
  await cdp.close();
}
