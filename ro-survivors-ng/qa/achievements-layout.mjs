/** 使用開發伺服器和獨立 Chromium 儲存空間驗證事蹟記錄者的桌面與手機版面。 */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const url = new URL('/characters', process.argv[2] ?? 'http://127.0.0.1:4407');
const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
try {
  const page = await browser.newPage({ locale: 'zh-TW', reducedMotion: 'reduce' });
  page.setDefaultTimeout(60_000);
  await page.addInitScript(() => {
    localStorage.setItem('ro-survivors.characters.v1', JSON.stringify([{
      id: 'qa-hero', slot: 0, name: '莉芙', job: 'swordsman', record: {},
      look: { gender: 'f', cloth: 0, hair: 1, hairColor: 0 },
    }]));
  });
  await page.goto(url.href);
  await page.locator('#slots [data-slot]').first().click();
  await page.locator('#btn-play').click();
  await page.locator('app-town canvas.town-canvas').waitFor();
  await page.evaluate(() => window.ng.getComponent(document.querySelector('app-town')).interactNpc('chronicle'));
  const panel = page.locator('ro-achievements dialog[open]');
  await panel.locator('[role=tab]').first().click();
  await panel.locator('.chr-row').first().waitFor();
  await page.evaluate(() => document.fonts.ready);

  // 桌面沿用遠征隊長的尺寸，手機與直向桌面保留原本的視窗比例。
  for (const [width, height, expectedWidth, expectedHeight, columns, desktop] of [
    [390, 844, 374, 828, 1, false],
    [844, 390, 820, 366, 2, false],
    [1340, 1559, 1280, 800, 2, false],
    [1280, 800, 1268, 788, 2, true],
    [1440, 900, 1428, 888, 2, true],
    [1920, 1080, 1728, 1068, 3, true],
    [2560, 1440, 1984, 1240, 3, true],
  ]) {
    await page.setViewportSize({ width, height });
    // 等待視口單位與媒體查詢在同一個版面更新週期生效。
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.waitForFunction(() => !document.querySelector('ro-achievements dialog')
      .getAnimations({ subtree: true }).some(animation => animation instanceof CSSTransition));
    const label = `${width}×${height}`;
    const layout = await panel.evaluate(dialog => {
      const rect = dialog.getBoundingClientRect();
      const log = dialog.querySelector('#chr-log');
      const sizes = ['.chr-info b', '.chr-info small', '.progress-row', '#chr-filters button', '#chr-order', '#chr-incomplete']
        .map(selector => parseFloat(getComputedStyle(dialog.querySelector(selector)).fontSize));
      return {
        width: rect.width, height: rect.height, sizes,
        clipped: [...log.querySelectorAll('.chr-row')].filter(row => {
          const bounds = row.getBoundingClientRect();
          return [...row.querySelectorAll('.chr-info small, .progress-row')].some(element => {
            const content = element.getBoundingClientRect();
            return content.bottom > bounds.bottom + 1 || content.top < bounds.top - 1;
          });
        }).length,
        columns: getComputedStyle(log).gridTemplateColumns.split(' ').length,
        overflow: [...dialog.querySelectorAll('#chr-log, .chr-row, .toolbar, .chr-info b, .chr-info small')]
          .some(element => element.scrollWidth > element.clientWidth + 1),
      };
    });
    console.log(label, layout);
    assert.equal(layout.columns, columns, label);
    assert.equal(layout.overflow, false, label);
    assert.equal(Math.round(layout.width), expectedWidth, label);
    assert.equal(Math.round(layout.height), expectedHeight, label);
    if (desktop) {
      assert.equal(layout.clipped, 0, label);
      assert.ok(layout.sizes[0] >= 16 && layout.sizes.slice(1).every(size => size >= 14), label);
      await panel.locator('[role=tab]').nth(1).click();
      const sizes = await panel.locator('.chr-perk').first().evaluate(perk =>
        ['.chr-info b', '.chr-info small', '.chr-pips span']
          .map(selector => parseFloat(getComputedStyle(perk.querySelector(selector)).fontSize)));
      assert.ok(sizes[0] >= 16 && sizes.slice(1).every(size => size >= 14), label);
      await panel.locator('[role=tab]').first().click();
    } else {
      assert.deepEqual(layout.sizes, [12, 11, 10, 12, 12, 12], label);
    }
  }
} finally {
  await browser.close();
}
