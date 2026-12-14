import assert from 'node:assert/strict';
import { launchChrome } from './cdp.mjs';

const url = 'http://127.0.0.1:' + Number(process.argv[2] ?? 4173);
const cdp = await launchChrome({ width: 1280, height: 800 });
const timeout = { timeoutMs: 30000 };

/** 確認路由只有一個根元件與覆蓋層，並套用全域主題。 */
async function page(selector) {
  await cdp.wait(selector, timeout);
  assert.ok(await cdp.evaluate(() =>
    document.querySelectorAll('app-root').length === 1 &&
    document.querySelectorAll('ro-overlay-host').length === 1 &&
    getComputedStyle(document.documentElement).getPropertyValue('--fs-sm').trim().length > 0));
}

try {
  await cdp.goto(url + '/town/unknown-page');
  await page('app-title-page #wiki-btn');
  assert.equal(await cdp.evaluate(() => location.pathname), '/');
  // 從測試程序讀取版本，避免把測試請求誤認為頁面主動發出的更新檢查。
  const infoUrl = url + '/build-info.json';
  const response = await fetch(infoUrl);
  assert.ok(response.ok);
  const { version, commit } = await response.json();
  const displayed = await cdp.evaluate(() => document.querySelector('#sp-version')?.textContent.trim());
  assert.equal(displayed, 'v' + version + ' · ' + commit);
  const production = await cdp.evaluate(() => !!document.querySelector('script[src^="main-"]'));
  if (production) {
    await cdp.wait(async () => cdp.evaluate(href => performance.getEntriesByName(href).length > 0, infoUrl), timeout);
  }
  assert.equal(await cdp.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), 0);
  console.log(displayed, production ? '正式建置已檢查本機版本。' : '開發入口已載入。');
  await cdp.click('.sp-lang-btn');
  await cdp.wait('.sp-lang-list [aria-selected="false"]', timeout);
  const language = await cdp.evaluate(() =>
    document.querySelector('.sp-lang-list [aria-selected="false"]').dataset.lang);
  await cdp.click('.sp-lang-list [data-lang="' + language + '"]');
  await cdp.wait(async () => cdp.evaluate(expected =>
    document.querySelector('.sp-lang-btn b')?.textContent.toLowerCase() === expected, language), timeout);
  await cdp.click('app-changelog .sp-news-btn');
  await cdp.wait('#news-popup[open] .news-body h2', timeout);
  await cdp.pressKey('Escape');
  await cdp.wait(async () => cdp.evaluate(() => !document.querySelector('#news-popup[open]')), timeout);
  await cdp.click('#wiki-btn');
  await cdp.wait('ro-wiki-dialog .wk-nav-card[data-section="stats"]', timeout);
  await cdp.click('ro-wiki-dialog .wk-nav-card[data-section="stats"]');
  await cdp.wait('ro-wiki-dialog .wk-detail .wk-stat', timeout);
  await cdp.pressKey('Escape');
  await cdp.wait(async () => cdp.evaluate(() => !document.querySelector('dialog.wiki-window[open]')), timeout);
  await cdp.click('#talents-btn');
  await page('ro-talent-calculator-page');
  await cdp.goto(url + '/legal');
  await page('app-legal-page app-legal-notice');
  await cdp.click('app-legal-page a[href="/credits"]');
  await page('app-credits-page app-legal-notice');
  await cdp.goto(url + '/characters');
  await page('app-characters-page #slots button.slot.empty');
  assert.equal(await cdp.evaluate(() =>
    document.querySelector('.sp-lang-btn b')?.textContent.toLowerCase()), language);
  console.log('首頁轉址、主題、語系切換與保存、更新紀錄、百科、天賦、法律頁、製作名單和選角通過。');
} finally {
  await cdp.close();
}
