import assert from 'node:assert/strict';
import { launchChrome } from './cdp.mjs';
import { createBattleTestPlayer } from './battle-test-player.mjs';

const url = 'http://127.0.0.1:' + Number(process.argv[2] ?? 4173);
const cdp = await launchChrome({ width: 1280, height: 800 });

try {
  const id = await createBattleTestPlayer(cdp, url);
  const battle = url + '/battle?characterId=' + encodeURIComponent(id) + '&stageId=';
  await cdp.goto(battle + 'prontera');
  const speed = 'battle-hud .hud-map-controls battle-shortcuts [data-battle-control="speed"]';
  await cdp.wait(speed, { timeoutMs: 30000 });
  await cdp.evaluate(selector => document.querySelector(selector).focus(), speed);
  await cdp.send('Input.dispatchKeyEvent', {
    type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r',
  });
  await cdp.send('Input.dispatchKeyEvent', {
    type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13,
  });
  await cdp.wait(speed + '.active');
  await cdp.pressKey('Escape');
  const exit = 'pause-summary .pause-btns button:nth-of-type(3)';
  await cdp.wait(exit);
  await cdp.click(exit);
  await cdp.wait('app-town canvas.town-canvas', { timeoutMs: 25000 });
  console.log('快捷列投影、Enter 切換倍速、Escape 暫停與返回廣場通過。');

  // 只更新隔離瀏覽器的測試角色，讓劇情關卡通過進場檢查。
  await cdp.evaluate(id => {
    const key = 'ro-survivors.characters.v1';
    const roster = JSON.parse(localStorage.getItem(key));
    const player = roster.find(entry => entry.id === id);
    // 廣場返回時保存了上一局。正式進場規則會拒絕帶著未完成的普隆德拉快照進入沉船。
    localStorage.removeItem('ro-survivors.run.v1.' + id);
    player.mvpsDefeated = ['mastering', 'golden_thief_bug', 'moonlight'];
    player.jobLevel = 50;
    player.legacyStageGearAccess = ['sunken', 'prt_castle'];
    localStorage.setItem(key, JSON.stringify(roster));
  }, id);
  for (const stage of ['sunken_story', 'prt_castle']) {
    await cdp.goto(battle + stage);
    const dialog = 'battle-story-dialogue dialog[open]';
    await cdp.wait(dialog, { timeoutMs: 30000 });
    assert.ok(await cdp.evaluate(sel => document.activeElement.matches(sel + ' button'), dialog));
    await cdp.pressKey('Escape');
    assert.ok(await cdp.evaluate(sel => document.activeElement.matches(sel + ' button'), dialog));
    const before = await cdp.evaluate(() => document.querySelector('#story-text').textContent);
    await cdp.click(dialog + ' button');
    await cdp.wait(async () => cdp.evaluate(text => document.querySelector('#story-text')?.textContent !== text, before));
    console.log(stage + ' 對話取得焦點、Escape 保留對話與點擊換句通過。');
  }
} finally {
  await cdp.close();
}
