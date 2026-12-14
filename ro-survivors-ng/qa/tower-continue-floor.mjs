#!/usr/bin/env node
/**
 * 無盡之塔樓層模式的瀏覽器驗收。需要 ng build --configuration development。
 * 用法：node qa/tower-continue-floor.mjs [--dist <browser 目錄>] [--assets-dir <素材目錄>]
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as delay } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { launchChrome } from './cdp.mjs';

const DIST = process.env.QA_DIST ?? path.join(import.meta.dirname, '../dist/ro-survivors-ng/browser');
const SAVE = new URL('../src/web/adapters/save-transfer/test-data/original-browser-export.json', import.meta.url);
const CHARACTER_KEY = 'ro-survivors.characters.v1';
const CHARACTER_ID = 'x07gn100mxawa510';
const SUMMARY = 'pause-summary .summary-window';
const CONTINUE = `${SUMMARY} .go-chips button`;
const WAIT = { timeoutMs: 25_000 };

async function startServer(dist, assetsDir) {
  const args = [path.join(import.meta.dirname, 'serve.py'), path.resolve(dist), '0'];
  if (assetsDir) args.push('--assets-dir', path.resolve(assetsDir));
  const server = spawn('python3', args, { stdio: ['ignore', 'pipe', 'pipe'] });
  const lines = createInterface({ input: server.stdout });
  let stderr = '';
  server.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
  const closed = new Promise((resolve) => server.once('close', resolve));
  const stop = async () => {
    if (server.exitCode === null && server.signalCode === null) server.kill();
    await Promise.race([closed, delay(2500, undefined, { ref: false })]);
  };
  try {
    const url = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('等待 qa/serve.py 啟動逾時')), 10_000);
      const finish = (error, url) => {
        clearTimeout(timer);
        if (error) reject(error);
        else resolve(url);
      };
      lines.on('line', (line) => {
        const ready = /^READY (http:\/\/127\.0\.0\.1:\d+\/)$/u.exec(line);
        if (ready) finish(null, ready[1]);
      });
      server.once('error', (error) => finish(error));
      server.once('close', (code) => finish(new Error(`qa/serve.py 結束，exit=${code}\n${stderr}`)));
    });
    return { url, stop, stderr: () => stderr.trim() };
  } catch (error) {
    await stop();
    throw error;
  }
}

function installProbe() {
  const pending = new Map();
  const frames = new Map();
  const request = window.requestAnimationFrame.bind(window);
  const cancel = window.cancelAnimationFrame.bind(window);
  const probe = {
    pending, frames, request, sounds: [], clicks: [], inits: [], settlements: [],
    page() {
      const host = document.querySelector('app-battle');
      return host && window.ng?.getComponent?.(host);
    },
  };
  window.towerQa = probe;
  window.requestAnimationFrame = (callback) => {
    const handle = request((stamp) => {
      pending.delete(handle);
      const counter = frames.get(callback) ?? { count: 0, sameFrame: 0, last: -1 };
      counter.count += 1;
      if (stamp === counter.last) counter.sameFrame += 1;
      counter.last = stamp;
      frames.set(callback, counter);
      callback.call(window, stamp);
    });
    pending.set(handle, callback);
    return handle;
  };
  window.cancelAnimationFrame = (handle) => {
    pending.delete(handle);
    cancel(handle);
  };

  const audioStart = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...args) {
    const result = audioStart.apply(this, args);
    const page = probe.page();
    const audio = page?.battleSfx;
    if (this.context === audio?.ctx && this.buffer && this.context.state === 'running') {
      for (const [url, buffer] of audio.bufferCache) {
        if (buffer === this.buffer) probe.sounds.push({ url, floor: page.state?.endless?.floor });
      }
    }
    return result;
  };

  document.addEventListener('click', (event) => {
    const button = event.target.closest?.('pause-summary .summary-window .go-chips button');
    if (button) probe.clicks.push({ text: button.textContent.trim(), trusted: event.isTrusted });
  }, { capture: true });
}

async function seedSave(browser, baseUrl) {
  const fixture = JSON.parse(await readFile(SAVE, 'utf8'));
  assert.equal(fixture.format, 'ro-survivors-save');
  const value = fixture.data[CHARACTER_KEY];
  const roster = typeof value === 'string' ? JSON.parse(value) : value;
  const character = roster.find(({ id }) => id === CHARACTER_ID);
  assert.ok(character, '共同存檔應包含測試角色');
  // 原作存檔的角色是一轉。補上本案例所需的第二職業、入塔資格與全新塔進度。
  Object.assign(character, {
    promotion: 'knight',
    mvpsDefeated: ['mastering'],
    endless: { reached: 1, best: 0, earned: 0, spent: 0, ups: {}, skills: ['bash'] },
  });
  fixture.data[CHARACTER_KEY] = roster;
  await browser.goto(new URL('/characters', baseUrl).href);
  await browser.evaluate((data) => {
    for (const [key, entry] of Object.entries(data)) {
      localStorage.setItem(key, typeof entry === 'string' ? entry : JSON.stringify(entry));
    }
    localStorage.setItem('ro-survivors:settings', JSON.stringify({
      lang: 'es', master: 1, sfx: 1, muted: false, muteHidden: false, autoPause: false,
    }));
    localStorage.setItem('ro-survivors:tower-speed', '1');
  }, fixture.data);
}

async function waitForFloor(browser, floor) {
  await browser.wait(() => browser.evaluate((expected) => {
    const route = new URL(location.href);
    const page = window.towerQa.page();
    const hud = document.querySelector('#endless-hud .eh-row strong');
    const score = document.querySelector('#endless-hud .eh-score');
    return route.pathname === '/battle' && route.searchParams.get('stageId') === 'endless'
      && route.searchParams.get('floor') === String(expected)
      && page?.loop?.running && page?.state?.endless?.floor === expected
      && page.state.endless.floorsNext !== null
      && hud?.innerText.trim() === `Piso ${expected}` && score?.innerText.trim() === 'Por pisos';
  }, floor), { ...WAIT, label: `網址、迴圈與 HUD 顯示樓層模式第 ${floor} 層` });
}

async function readProgress(browser) {
  return browser.evaluate((key, id) => {
    const character = JSON.parse(localStorage.getItem(key)).find((entry) => entry.id === id);
    const { best, reached, earned } = character.endless;
    return { best, reached, earned };
  }, CHARACTER_KEY, CHARACTER_ID);
}

async function watchContinuation(browser) {
  await browser.evaluate(() => {
    const probe = window.towerQa;
    const page = probe.page();
    probe.firstLoop = page.loop;
    probe.firstSimulator = page.simulator;
    const loops = new Set([page.loop]);
    probe.loops = loops;
    const loopPrototype = Object.getPrototypeOf(page.loop);
    const start = loopPrototype.start;
    loopPrototype.start = function (...args) {
      loops.add(this);
      return start.apply(this, args);
    };
    const simulatorPrototype = Object.getPrototypeOf(page.simulator);
    const init = simulatorPrototype.init;
    simulatorPrototype.init = function (config) {
      probe.inits.push({
        stageId: config.stageId, floor: config.towerStartFloor, floorMode: config.towerFloorsMode,
      });
      return init.call(this, config);
    };
    const settle = page.runs.settle;
    page.runs.settle = function (id, rewards, ...rest) {
      probe.settlements.push({ id, settleId: rewards.settleId, highestClearedFloor: rewards.endless?.highestClearedFloor });
      return settle.call(this, id, rewards, ...rest);
    };
  });
}

async function completeFloor(browser, floor) {
  // 以已載入的正式模擬器建立單層測試戰況。讓迴圈產生敵人、施放 Bash、計分、判定通關和結算。
  await browser.wait(() => browser.evaluate(() => {
    const simulator = window.towerQa.page()?.simulator;
    return simulator?.endless?.state === 'fight' && simulator.monsters.some((monster) => !monster.dead);
  }), { ...WAIT, label: `第 ${floor} 層已由模擬器生成敵人` });
  const target = await browser.evaluate((expected) => {
    const { simulator } = window.towerQa.page();
    const tower = simulator.endless;
    const bash = simulator.skills.find(({ id }) => id === 'bash');
    const monster = simulator.monsters.find((entry) => !entry.dead);
    if (tower.spec.floor !== expected || tower.maxFloor <= expected || tower.spec.bosses.length !== 0 || !bash || !monster) {
      throw new Error('目前戰況不符合單層驗收場景');
    }
    // 縮短案例。只有實際擊殺能取得分數，只有遊戲計時器到期能觸發通關。
    tower.maxFloor = expected;
    tower.quota = 1;
    monster.x = simulator.playerX + 40;
    monster.y = simulator.playerY;
    monster.hp = 1;
    for (const skill of simulator.skills) skill.cooldownMs = skill === bash ? 0 : 1000;
    return monster.id;
  }, floor);
  await browser.wait(() => browser.evaluate((id) => {
    const { simulator } = window.towerQa.page();
    return simulator.endless.floorScore >= simulator.endless.quota
      && !simulator.monsters.some((monster) => monster.id === id && !monster.dead);
  }, target), { ...WAIT, label: `第 ${floor} 層實際擊殺並取得樓層配額` });
  const played = await browser.wait(() => browser.evaluate((expected) => window.towerQa.sounds.find(({ floor, url }) =>
    floor === expected && /\/ef_bash\.wav$/u.test(url)), floor), {
    timeoutMs: 8_000, label: `第 ${floor} 層 Bash 已啟動 AudioBufferSourceNode`,
  }).catch((error) => ({ error: error.message }));
  await browser.evaluate(() => { window.towerQa.page().simulator.endless.leftMs = 1; });
  await browser.wait(SUMMARY, { ...WAIT, label: `第 ${floor} 層完成的結算畫面` });
  const summary = await browser.evaluate(() => window.towerQa.page().state.summary);
  assert.ok(summary.victory, `第 ${floor} 層結算應為通關`);
  assert.equal(summary.endless.startFloor, floor);
  assert.equal(summary.endless.highestClearedFloor, floor);
  assert.equal(summary.endless.clearedFloors, 1);
  assert.equal(summary.endless.pointsEarned, 1);
  return played;
}

async function sampleLoops(browser) {
  return browser.evaluate(async () => {
    const probe = window.towerQa;
    const loop = probe.page().loop;
    const oldLoop = probe.firstLoop;
    const count = (callback) => probe.frames.get(callback)?.count ?? 0;
    const frameSource = loop.frame.toString();
    const knownFrames = new Map([...probe.frames.keys()].map((callback) => [callback, count(callback)]));
    const before = count(loop.frame);
    const oldBefore = count(oldLoop.frame);
    // 以原生 RAF 等待 12 個畫格。採樣用回呼不計入遊戲迴圈。
    for (let i = 0; i < 12; i += 1) await new Promise((resolve) => probe.request(resolve));
    return {
      sameLoop: loop === oldLoop,
      sameSimulator: probe.page().simulator === probe.firstSimulator,
      activeLoops: [...probe.loops].filter((candidate) => candidate.running).length,
      recurringGameCallbacks: [...probe.frames.keys()].filter((callback) =>
        callback.toString() === frameSource && count(callback) > (knownFrames.get(callback) ?? 0)).length,
      oldRunning: oldLoop.running,
      oldPending: [...probe.pending.values()].includes(oldLoop.frame),
      oldFrames: count(oldLoop.frame) - oldBefore,
      newFrames: count(loop.frame) - before,
      repeatedFrames: probe.frames.get(loop.frame)?.sameFrame ?? 0,
      inits: probe.inits,
      clicks: probe.clicks,
    };
  });
}

async function run(dist, assetsDir) {
  const server = await startServer(dist, assetsDir);
  let browser;
  const failures = [];
  const check = (label, verify) => {
    try {
      verify();
      console.log(`通過 ${label}`);
    } catch (error) {
      failures.push(label);
      console.error(`失敗 ${label}\n${error.message}`);
    }
  };

  try {
    browser = await launchChrome({ extraArgs: ['--lang=es'] });
    await browser.send('Page.addScriptToEvaluateOnNewDocument', { source: `(${installProbe.toString()})();` });
    await seedSave(browser, server.url);
    const before = await readProgress(browser);
    const first = new URL('/battle', server.url);
    first.search = new URLSearchParams({ characterId: CHARACTER_ID, stageId: 'endless', floor: '1' });
    await browser.goto(first.href);
    await browser.wait(() => browser.evaluate(() => typeof window.ng?.getComponent === 'function'), {
      timeoutMs: 8_000, label: 'Angular 開發工具。此腳本需要 ng build --configuration development',
    });
    await waitForFloor(browser, 1);
    await watchContinuation(browser);
    await browser.click('#endless-hud .eh-row strong'); // 以實際手勢解鎖 WebAudio。
    console.log('第 1 層已進入樓層模式', before);

    const audio1 = await completeFloor(browser, 1);
    const atButton = await readProgress(browser);
    const nextLabel = 'Seguir en el piso 2';
    const labels = await browser.evaluate((selector) => [...document.querySelectorAll(selector)]
      .filter((button) => button.getClientRects().length > 0)
      .map((button) => button.textContent.trim()), CONTINUE);
    assert.deepEqual(labels, [nextLabel]);
    await browser.click(CONTINUE);
    await waitForFloor(browser, 2);
    const afterClick = await readProgress(browser);
    const loops = await sampleLoops(browser);
    console.log('切換樓層', JSON.stringify({ before, atButton, afterClick, loops, audio1 }));

    check('a. 真實點擊一次，網址、HUD 與模擬器進入第 2 層', () => {
      assert.deepEqual(loops.clicks, [{ text: nextLabel, trusted: true }]);
      assert.equal(loops.sameSimulator, false);
      assert.deepEqual(loops.inits, [{ stageId: 'endless', floor: 2, floorMode: true }]);
    });
    check('b. 第 1 層存檔在繼續前後保留，獎勵只計一次', () => {
      assert.deepEqual(atButton, { best: 1, reached: 2, earned: before.earned + 1 });
      assert.deepEqual(afterClick, atButton);
    });
    check('d. 舊迴圈已停止，第 2 層只有一個執行中的 GameLoop', () => {
      assert.deepEqual({
        sameLoop: loops.sameLoop, activeLoops: loops.activeLoops,
        recurringGameCallbacks: loops.recurringGameCallbacks, oldRunning: loops.oldRunning,
        oldPending: loops.oldPending, oldFrames: loops.oldFrames, repeatedFrames: loops.repeatedFrames,
      }, {
        sameLoop: false, activeLoops: 1, recurringGameCallbacks: 1, oldRunning: false,
        oldPending: false, oldFrames: 0, repeatedFrames: 0,
      });
      assert.ok(loops.newFrames >= 8 && loops.newFrames <= 13, `採樣 12 個畫格，遊戲回呼 ${loops.newFrames} 次`);
    });

    const audio2 = await completeFloor(browser, 2);
    const afterSecond = await readProgress(browser);
    const settlements = await browser.evaluate(() => window.towerQa.settlements);
    console.log('第 2 層結算', JSON.stringify({ afterClick, afterSecond, settlements, audio2 }));
    check('c. 第 2 層再次寫入存檔，增加塔點與樓層紀錄', () => {
      assert.deepEqual(afterSecond, { best: 2, reached: 3, earned: afterClick.earned + 1 });
    });
    check('e. 第 2 層 Bash 音效啟動真實 WebAudio 音源', () => {
      assert.equal(audio2.floor, 2, audio2.error);
      assert.match(audio2.url, /\/ef_bash\.wav$/u);
    });
  } catch (error) {
    failures.push('流程');
    console.error('流程失敗', error);
  } finally {
    if (browser) {
      check('f. 零對外請求與零瀏覽器錯誤', () => {
        assert.deepEqual({ requests: browser.blockedRequests, errors: browser.consoleErrors },
          { requests: [], errors: [] });
      });
      await browser.close();
    }
    await server.stop();
    if (server.stderr()) console.error('靜態伺服器日誌', server.stderr());
  }
  if (failures.length > 0) throw new Error(`驗收失敗 ${failures.join('、')}`);
}

const { values } = parseArgs({
  options: {
    dist: { type: 'string', default: DIST },
    'assets-dir': { type: 'string', default: process.env.QA_ASSETS_DIR },
    help: { type: 'boolean', short: 'h' },
  },
});
if (values.help) {
  console.log('用法：node qa/tower-continue-floor.mjs [--dist <browser 目錄>] [--assets-dir <素材目錄>]');
} else {
  try {
    await run(values.dist, values['assets-dir']);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
