import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gzipSync } from 'node:zlib';
import { compressSave, decodeSaveCode, encodeSaveCodes } from '../../ro-survivors-frontend-2026-12-02/save-code.js';
import { launchChrome } from './cdp.mjs';
import { createBattleTestPlayer } from './battle-test-player.mjs';

const url = 'http://127.0.0.1:' + Number(process.argv[2] ?? 4173);
const fixture = new URL('../src/web/adapters/save-transfer/test-data/original-browser-export.json', import.meta.url);
const legacy = JSON.parse(fs.readFileSync(fixture, 'utf8'));
const roster = 'ro-survivors.characters.v1';
const dialog = 'app-save-transfer .save-preview[open]';
const browser = await launchChrome({ width: 1280, height: 800 });

/** 等待視窗關閉後再點下一個動作，防止點到前一個畫面的按鈕。 */
async function dismiss() {
  // 重複備份時列數相同，先等新一輪畫面更新，避免在交易中點擊關閉。
  await browser.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))));
  await browser.wait(dialog + ' [roWindowFooter] button:first-child:not(:disabled)');
  await browser.click(dialog + ' [roWindowFooter] button:first-child');
  await browser.wait(dialog, { hidden: true });
}

/** 直接填入測試文字，不讀取系統剪貼簿。 */
async function paste(text) {
  await browser.wait('#save-code-input');
  await browser.evaluate(value => {
    const input = document.querySelector('#save-code-input');
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, text);
  await browser.wait(dialog + ' [role="alert"]', { hidden: true });
  await browser.click('[data-preview-code]');
}

/** 只確認測試角色的名稱，避免輸出整份存檔。 */
async function current() {
  return browser.evaluate(key => JSON.parse(localStorage.getItem(key))[0].name, roster);
}

/** 檢查歷史清單在交易完成後的內容與順序。 */
async function history(names) {
  await browser.wait(async () => browser.evaluate(expected => {
    const rows = [...document.querySelectorAll('.history-row')];
    return !document.querySelector('[data-manual]')?.disabled &&
      rows.length === expected.length && rows.every((row, i) => row.innerText.includes(expected[i]));
  }, names), { label: '存檔紀錄順序' });
}

try {
  await createBattleTestPlayer(browser, url);
  await browser.click('#open-save-manager');
  // 剪貼簿替身僅存在於暫時分頁，避免影響使用者的剪貼簿。
  await browser.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async value => { window.testCopy = value; } },
    });
  });
  await browser.click('[data-copy-code]');
  await browser.wait('app-save-code textarea');
  if (process.argv[3]) await browser.screenshot(process.argv[3] + '-code.png');
  for (const format of ['ROS1', 'ROS1Z']) {
    await browser.evaluate(value => {
      const select = document.querySelector('app-save-code select');
      select.value = value;
      select.dispatchEvent(new Event('change'));
    }, format);
    await browser.click('app-save-code button.primary');
    await browser.wait('app-save-code [role="status"]');
    const code = await browser.evaluate(() => window.testCopy);
    assert.ok(code.startsWith(format + '-'));
    const original = JSON.parse(await decodeSaveCode(code));
    assert.equal(original.version, 2);
    assert.equal(original.data[roster][0].name, 'QA Knight');
  }
  await dismiss();
  await browser.click('[data-history]');
  await browser.click('[data-manual]');
  await history(['QA Knight']);
  await browser.click('[data-manual]');
  await history(['QA Knight']);
  await dismiss();

  const parts = encodeSaveCodes(await compressSave(JSON.stringify(legacy)), true, 150);
  const newer = encodeSaveCodes(await compressSave(JSON.stringify({ ...legacy, version: 99 })), true);
  const other = encodeSaveCodes(await compressSave(JSON.stringify({ ...legacy, exportedAt: new Date().toISOString() })), true, 150);
  const oversized = 'ROS1-' + gzipSync(Buffer.alloc(16 * 1024 * 1024 + 1, 32)).toString('base64url');
  await browser.click('[data-paste-code]');
  for (const text of ['ROS1-invalid', parts.slice(1).join(' '), [other[0], ...parts.slice(1)].join(' '), newer[0], oversized]) {
    await paste(text);
    await browser.wait(dialog + ' [role="alert"]');
    assert.equal(await current(), 'QA Knight');
    assert.equal(await browser.visible('[data-confirm]'), false);
  }
  await paste(parts.reverse().join('\n'));
  await browser.wait(dialog + ' summary');
  assert.equal(await current(), 'QA Knight');
  await browser.click('[data-confirm]');
  await browser.wait(dialog + ' a[download]');
  assert.equal(await current(), 'Legacy Marina');
  await dismiss();
  await browser.click('[data-export-compatible]');
  await browser.click('[data-code-toggle]');
  await browser.wait('app-save-code textarea');
  const compatible = await browser.evaluate(() => document.querySelector('app-save-code textarea').value);
  const roundTrip = JSON.parse(await decodeSaveCode(compatible));
  assert.equal(roundTrip.version, 1);
  assert.equal(roundTrip.data[roster][0].id, legacy.data[roster][0].id);
  await dismiss();
  await browser.goto(url + '/characters');
  await browser.click('#open-save-manager');
  await browser.click('[data-history]');
  await history(['QA Knight']);
  await browser.click('[data-restore]');
  await browser.wait(dialog + ' summary');
  assert.equal(await current(), 'Legacy Marina');
  await browser.click('[data-confirm]');
  await browser.wait(dialog + ' a[download]');
  assert.equal(await current(), 'QA Knight');
  await dismiss();
  await browser.click('[data-history]');
  await history(['Legacy Marina', 'QA Knight']);
  for (const name of ['Aster', 'Beryl']) {
    await browser.evaluate((key, value) => {
      const characters = JSON.parse(localStorage.getItem(key));
      characters[0].name = value;
      localStorage.setItem(key, JSON.stringify(characters));
    }, roster, name);
    await browser.click('[data-manual]');
    await history(name === 'Aster' ? ['Aster', 'Legacy Marina', 'QA Knight'] : ['Beryl', 'Aster', 'Legacy Marina']);
  }
  if (process.argv[3]) await browser.screenshot(process.argv[3] + '-history.png');
  await browser.click('[data-restore]', { index: 1 });
  await browser.wait(dialog + ' summary');
  // 在暫時分頁中止實際的寫入交易，驗證沒有提前取代或刪除紀錄。
  await browser.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      const req = put.apply(this, args);
      this.transaction.abort();
      IDBObjectStore.prototype.put = put;
      return req;
    };
  });
  await browser.click('[data-confirm]');
  await browser.wait(dialog + ' [role="status"]');
  await browser.wait(dialog + ' [roWindowFooter] button:not(:disabled)');
  assert.equal(await current(), 'Beryl');
  assert.equal(await browser.visible(dialog + ' a[download]'), false);
  await dismiss();
  await browser.click('[data-history]');
  await history(['Beryl', 'Aster', 'Legacy Marina']);
  console.log('存檔碼互通、錯碼拒絕、舊檔還原、三份紀錄輪替及 IndexedDB 交易中止通過。');
} catch (error) {
  if (process.argv[3]) await browser.screenshot(process.argv[3] + '-failed.png');
  throw error;
} finally {
  await browser.close();
}
