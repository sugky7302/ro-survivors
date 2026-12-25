import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';

const baseUrl = process.env.RO_TITLE_TEST_URL;
const screenshotDir = process.env.RO_TITLE_SCREENSHOTS;
const viewports = [
  { width: 1340, height: 1559, layout: 'widePortrait', minShowcaseWidth: 900, deviceScaleFactor: 2, footerVisible: true },
  { width: 1024, height: 1366, layout: 'widePortrait', minShowcaseWidth: 700, footerVisible: true },
  { width: 834, height: 1194, layout: 'widePortrait', minShowcaseWidth: 620, footerVisible: true },
  { width: 821, height: 900, layout: 'widePortrait', minShowcaseWidth: 600 },
  { width: 820, height: 900, layout: 'mobile' },
  { width: 834, height: 834, layout: 'desktop' },
  { width: 768, height: 1024, layout: 'mobile' },
  { width: 1280, height: 800, layout: 'desktop', showcaseWidth: 704 },
  { width: 1920, height: 1080, layout: 'desktop', showcaseWidth: 1152 },
  { width: 390, height: 844, layout: 'mobile', isMobile: true },
  { width: 390, height: 660, layout: 'mobile', isMobile: true },
];

let browser;
before(async () => {
  assert.ok(baseUrl, '請透過 RO_TITLE_TEST_URL 指定隔離的 Angular 站台');
  if (screenshotDir) await mkdir(screenshotDir, { recursive: true });
  browser = await chromium.launch({ channel: 'chrome' });
});
after(async () => browser?.close());

for (const scenario of viewports) {
  const { width, height, layout, deviceScaleFactor = 1, isMobile = false } = scenario;
  const size = `${width}x${height}`;
  test(`${size} 主頁面符合對應版型`, async () => {
    const context = await browser.newContext({
      viewport: { width, height }, deviceScaleFactor, isMobile, hasTouch: isMobile,
      reducedMotion: 'reduce', locale: 'zh-TW', colorScheme: 'light', serviceWorkers: 'block',
    });
    try {
      const page = await context.newPage();
      await page.goto(baseUrl);
      await page.locator('#sp-play.ready:not(:disabled)').waitFor();
      await page.waitForFunction(() => {
        const image = document.querySelector('ro-title-showcase img');
        return image?.complete && image.naturalWidth > 0;
      });
      await page.evaluate(async () => {
        await document.querySelector('ro-title-showcase img').decode();
        await document.fonts.ready;
      });
      const { logo, play, showcase, footer, pageWidth, scrollWidth, scrollHeight } =
        await page.evaluate(() => {
          const root = document.querySelector('app-title-page');
          return {
            logo: document.querySelector('ro-brand').getBoundingClientRect().toJSON(),
            play: document.querySelector('#sp-play').getBoundingClientRect().toJSON(),
            showcase: document.querySelector('ro-title-showcase').getBoundingClientRect().toJSON(),
            footer: document.querySelector('#splash > footer').getBoundingClientRect().toJSON(),
            pageWidth: root.clientWidth,
            scrollWidth: root.scrollWidth,
            scrollHeight: root.scrollHeight,
          };
        });
      if (screenshotDir) await page.screenshot({ path: join(screenshotDir, `${size}.png`) });

      assert.equal(scrollWidth, pageWidth, '主頁面沒有橫向捲動');
      assert.ok(Math.abs(footer.bottom - scrollHeight) <= 1, '頁尾在頁面的最底部');
      if (layout === 'desktop') {
        assert.ok(play.right < showcase.left, '開始按鈕位於玩法展示左側');
        if (scenario.showcaseWidth) assert.equal(Math.round(showcase.width), scenario.showcaseWidth);
      } else {
        assert.ok(logo.bottom <= play.top, '標誌位於開始按鈕上方');
        assert.ok(play.bottom <= showcase.top, '開始按鈕位於玩法展示上方');
        for (const box of [logo, play, showcase]) {
          assert.ok(Math.abs((box.left + box.right - pageWidth) / 2) <= 1, '主內容水平置中');
        }
      }
      if (layout === 'widePortrait') {
        assert.ok(showcase.width >= scenario.minShowcaseWidth, '玩法展示利用直向視窗的可用寬度');
        assert.ok(logo.top < height / 4, '標誌位於場景上方');
      }
      if (scenario.footerVisible) {
        assert.equal(scrollHeight, height, '有足夠高度時可在直向視窗內看見頁尾');
      }
    } finally {
      await context.close();
    }
  });
}
