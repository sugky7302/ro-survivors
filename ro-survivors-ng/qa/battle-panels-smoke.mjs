import assert from 'node:assert/strict';
import { launchChrome } from './cdp.mjs';
import { createBattleTestPlayer } from './battle-test-player.mjs';

const url = 'http://127.0.0.1:' + Number(process.argv[2] ?? 4173);
const cdp = await launchChrome({ width: 1280, height: 800 });
const timeout = { timeoutMs: 30000 };
const pauseMenu = 'pause-summary .pause-btns';

/** 透過聊天欄送出測試指令。只使用本次隔離瀏覽器的測試角色。 */
async function submitCommand(command) {
  if (await cdp.evaluate(() => !!document.querySelector('.chat-launch'))) await cdp.click('.chat-launch');
  await cdp.wait('[data-chat-input]');
  await cdp.evaluate(value => {
    const input = document.querySelector('[data-chat-input]');
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.form.requestSubmit();
  }, command);
  await cdp.wait(() => cdp.evaluate(() => !document.querySelector('[data-chat-input]')?.value));
}

try {
  const id = await createBattleTestPlayer(cdp, url);
  await cdp.goto(url + '/battle?characterId=' + encodeURIComponent(id) + '&stageId=prontera');
  await cdp.wait('#hud-portrait', timeout);
  await cdp.click('#run-stats-btn');
  await cdp.wait('battle-stat-window');
  await cdp.pressKey('Escape');
  await cdp.wait('battle-stat-window', { hidden: true });
  assert.equal(await cdp.visible(pauseMenu), false);

  await cdp.pressKey('KeyK');
  await cdp.wait('dps-meter');
  await cdp.pressKey('Escape');
  await cdp.wait(pauseMenu);
  assert.equal(await cdp.visible('dps-meter'), true);
  await cdp.pressKey('Escape');
  await cdp.wait(pauseMenu, { hidden: true });
  await cdp.pressKey('KeyK');
  await cdp.wait('dps-meter', { hidden: true });
  console.log('Escape 優先關閉角色資訊。桌面傷害欄在暫停前後維持開啟。');

  await submitCommand('/levelup');
  const picker = '.picker-overlay:not(.pk-warmup) #picker';
  await cdp.wait(picker + '[aria-busy="false"] .pk-card');
  await cdp.pressKey('Escape');
  assert.equal(await cdp.visible(picker), true);
  assert.equal(await cdp.visible(pauseMenu), false);
  await cdp.click(picker + ' .pk-card');
  await cdp.wait(() => cdp.evaluate(sel => !document.querySelector(sel), picker));
  console.log('升級選卡完成。');
  await submitCommand('/item 1104 1');
  await submitCommand('/card 4001');
  await cdp.pressKey('Escape');
  const loot = 'pause-summary .paused-loot .loot-trigger';
  await cdp.wait(loot);
  const labels = await cdp.evaluate(sel => Array.from(document.querySelectorAll(sel), el => el.ariaLabel), loot);
  console.log('暫停背包', labels);
  assert.ok(labels.every(Boolean) && new Set(labels).size >= 2);
  await cdp.click('pause-summary .pause-btns button:first-child');
  await submitCommand('/spawn mastering 20 boss');
  await cdp.wait('pause-summary .summary-window', timeout);
  await cdp.pressKey('Escape');
  assert.equal(await cdp.visible('pause-summary .summary-window'), true);
  assert.equal(await cdp.visible(pauseMenu), false);
  await cdp.wait('.summary-window .loot-trigger');
  const result = await cdp.evaluate(() => Array.from(document.querySelectorAll('.summary-window .loot-trigger'), el => el.ariaLabel));
  for (const label of labels) assert.ok(result.includes(label));
  await cdp.click('.summary-window .btn-row button:last-child');
  await cdp.wait('app-town canvas.town-canvas', timeout);
  console.log('結算保留背包內容，確認後返回廣場。');
} catch (error) {
  console.log(await cdp.evaluate(() => document.body.innerText.slice(-650)));
  throw error;
} finally {
  await cdp.close();
}
