import assert from 'node:assert/strict';
import { createBattleTestPlayer } from './battle-test-player.mjs';
import { launchChrome } from './cdp.mjs';

const url = 'http://127.0.0.1:' + Number(process.argv[2] ?? 4173);
const cdp = await launchChrome({ width: 1280, height: 800 });

/** 讀取本次驗證涉及的永久獎勵、角色、重播和續玩鍵，排除顯示偏好。 */
function progress() {
  return Object.fromEntries(Object.keys(localStorage).sort()
    .filter(key => /^ro-survivors\.(?:characters|account|achievements|pets|cosmetics|run|cheat-run|tower-replays)\./.test(key))
    .map(key => [key, localStorage.getItem(key)]));
}

try {
  const id = await createBattleTestPlayer(cdp, url);
  const player = encodeURIComponent(id);
  const battle = url + '/battle?characterId=' + player + '&stageId=';
  const town = 'app-town canvas.town-canvas';
  const timeout = { timeoutMs: 30000 };
  const key = 'ro-survivors.run.v1.' + id;
  await cdp.goto(battle + 'prontera');
  await cdp.wait('[data-testid="hud-name"]', timeout);
  await cdp.pressKey('Escape');
  const exit = 'pause-summary .pause-btns button:nth-of-type(3)';
  await cdp.wait(exit);
  await cdp.click(exit);
  await cdp.wait(town, timeout);
  const first = await cdp.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
  assert.ok(first?.runId && first.stage === 'prontera');

  await cdp.goto(battle + 'prontera&resume=1');
  await cdp.wait('[data-testid="hud-name"]', timeout);
  await cdp.wait(async () => cdp.evaluate((key, time) => {
    const saved = JSON.parse(localStorage.getItem(key));
    return saved?.time >= time + 9.999;
  }, key, first.time), { timeoutMs: 60000 });
  const saved = await cdp.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
  assert.equal(saved.runId, first.runId);
  await cdp.pressKey('Escape');
  await cdp.wait(exit);
  await cdp.click(exit);
  await cdp.wait(town, timeout);
  const suspended = await cdp.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
  assert.equal(suspended.runId, first.runId);
  assert.ok(suspended.time >= saved.time);
  console.log('離場、續玩及十秒檢查均使用同一個 runId。');

  // 只在臨時瀏覽器安裝舊格式重播，保留真正的續玩快照供離場後比對。
  await cdp.evaluate(id => {
    const roster = JSON.parse(localStorage.getItem('ro-survivors.characters.v1'));
    const hero = roster.find(entry => entry.id === id);
    Object.assign(hero, { job: 'swordsman', promotion: 'knight', level: 60, jobLevel: 50, mvpsDefeated: ['mastering'] });
    localStorage.setItem('ro-survivors.characters.v1', JSON.stringify(roster));
    localStorage.setItem('ro-survivors.tower-replays.v1', JSON.stringify([{
      id: 'qa-legacy', characterId: id, characterName: hero.name, job: hero.job, promotion: hero.promotion,
      startFloor: 1, maxFloor: 10, floorReached: 1, score: 0, seed: 345, startedAt: 1, bossTreeRules: 16,
      runs: [{ ticks: 180, moveX: 1, moveY: 0 }], picks: [], totalTicks: 180,
    }]));
  }, id);
  const original = await cdp.evaluate(progress);
  await cdp.goto(battle + 'endless&replayId=qa-legacy');
  await cdp.wait('#demo-bar .demo-play', timeout);
  await cdp.wait(async () => cdp.evaluate(() => document.querySelector('.demo-track')?.valueAsNumber > 0), timeout);
  await cdp.click('.demo-play');
  await cdp.wait(200);
  const paused = await cdp.evaluate(() => document.querySelector('.demo-track').valueAsNumber);
  await cdp.wait(300);
  assert.equal(await cdp.evaluate(() => document.querySelector('.demo-track').valueAsNumber), paused);
  // 取六秒樣本的中點，避開測試角色在較長錄製中提前戰敗的情況。
  await cdp.click('.demo-track');
  await cdp.wait(async () => cdp.evaluate(() =>
    Math.abs(document.querySelector('.demo-track').valueAsNumber - 90) < 4));
  const middle = await cdp.evaluate(() => document.querySelector('.demo-track').valueAsNumber);
  await cdp.evaluate(() => document.querySelector('.demo-track').focus());
  await cdp.pressKey('ArrowLeft');
  await cdp.wait(async () => cdp.evaluate(
    expected => document.querySelector('.demo-track').valueAsNumber === expected, middle - 30));
  // 重用同一個 Angular 頁面與畫布。舊局已暫停，新局必須自行推進並清空舊面板。
  await cdp.evaluate(() => document.querySelector('.demo-track').blur());
  await cdp.pressKey('c');
  await cdp.wait('battle-stat-window', timeout);
  await cdp.evaluate(() => {
    const target = new URL(location.href);
    target.searchParams.set('reload', '1');
    window.previousBattleCanvas = document.querySelector('battle-arena-canvas .battle-canvas');
    history.pushState(null, '', target.href);
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  await cdp.wait(async () => cdp.evaluate(() =>
    !document.querySelector('battle-stat-window') &&
    document.querySelector('.demo-track')?.valueAsNumber > 0), timeout);
  assert.ok(await cdp.evaluate(() => {
    const canvases = document.querySelectorAll('battle-arena-canvas .battle-canvas');
    return canvases.length === 1 && canvases[0] === window.previousBattleCanvas;
  }));
  assert.deepEqual(await cdp.evaluate(progress), original);
  console.log('同頁重新載入後只保留一張原戰鬥畫布。重播重新推進且舊能力值面板已關閉。');
  await cdp.click('.demo-exit');
  await cdp.wait(town, timeout);
  assert.deepEqual(await cdp.evaluate(progress), original);
  console.log('舊重播可暫停、跳轉、倒轉與離場，正式進度及原快照相符。');

  await cdp.goto(url + '/training-ground?characterId=' + player);
  await cdp.wait('main .switch[aria-expanded="false"]', timeout);
  await cdp.wait('battle-hud [data-testid="hud-name"]', timeout);
  await cdp.wait('dps-meter .dps-row', timeout);
  assert.ok(await cdp.evaluate(() => {
    const canvases = document.querySelectorAll('battle-arena-canvas .battle-canvas');
    return canvases.length === 1 && canvases[0].width > 0 && getComputedStyle(canvases[0]).visibility === 'visible';
  }));
  await cdp.pressKey('c');
  await cdp.wait('battle-stat-window', timeout);
  await cdp.pressKey('c');
  await cdp.pressKey('k');
  await cdp.wait(async () => cdp.evaluate(() => !document.querySelector('battle-stat-window, dps-meter')), timeout);
  await cdp.pressKey('k');
  await cdp.wait('dps-meter .dps-row', timeout);
  await cdp.wait('.history li details summary', timeout);
  await cdp.click('.history li details summary');
  await cdp.click('main .switch');
  await cdp.wait('ro-training-tools', timeout);
  assert.ok(await cdp.evaluate(() => !document.querySelector('dps-meter') &&
    document.querySelector('.history').getClientRects().length === 0));
  await cdp.click('main .controls button');
  await cdp.evaluate(() => {
    document.querySelector('.command input').value = '/lv 42';
    document.querySelector('.command button').click();
  });
  await cdp.wait(async () => cdp.evaluate(() =>
    document.querySelector('form[aria-labelledby="level-legend"] input').value === '42' &&
    document.querySelector('[data-testid="hud-level"] b').textContent === '42'), timeout);
  // 暫停時跨過十秒檢查點，繼續後必須能推進且保持原存檔。
  await cdp.evaluate(() => {
    document.querySelector('.command input').value = '/time 12:00';
    document.querySelector('.command button').click();
  });
  await cdp.wait('time#timer[datetime="PT720S"]', timeout);
  await cdp.click('button[value="replaceDummies"]');
  await cdp.click('main .switch');
  await cdp.wait('.history', timeout);
  await cdp.click('main .switch');
  await cdp.wait('ro-training-tools', timeout);
  await cdp.click('main .controls button');
  await cdp.wait(async () => cdp.evaluate(() =>
    Number(document.querySelector('time#timer').dateTime.slice(2, -1)) > 720), timeout);
  assert.deepEqual(await cdp.evaluate(progress), original);
  console.log('訓練局已掛載單一畫布。實際傷害、DPS、能力值視窗、暫停與等級指令通過。');
  await cdp.click('main[aria-labelledby="training-heading"] header a');
  await cdp.wait(town, timeout);
  assert.deepEqual(await cdp.evaluate(progress), original);
  assert.equal(await cdp.evaluate(() => document.querySelectorAll('battle-arena-canvas').length), 0);
  console.log('訓練場進出後，正式進度及原快照相符。');
} finally {
  await cdp.close();
}
