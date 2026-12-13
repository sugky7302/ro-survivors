import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createBattleTestPlayer } from './battle-test-player.mjs';
import { launchChrome } from './cdp.mjs';

const url = 'http://127.0.0.1:' + Number(process.argv[2] ?? 4173);
const cdp = await launchChrome({ width: 1280, height: 800 });
const timeout = { timeoutMs: 30000 };

/** 確認畫布已有可見像素，固定動作後才比對同一角色的影格。 */
async function preview() {
  await cdp.wait(async () => cdp.evaluate(() => {
    const canvas = document.querySelector('app-slot-character-preview canvas');
    return canvas?.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)
      .data.some((value, i) => i % 4 === 3 && value > 0);
  }), timeout);
  const pixels = await cdp.evaluate(() => document.querySelector('app-slot-character-preview canvas').toDataURL());
  return createHash('sha256').update(pixels).digest('hex');
}

try {
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  const id = await createBattleTestPlayer(cdp, url);
  const first = await preview();
  console.log('選角預覽', first);
  await cdp.goto(url + '/town?characterId=' + encodeURIComponent(id));
  // 只記錄 context 遺失次數，避免量測器持有已卸下的畫布。
  await cdp.evaluate(() => { window.releasedContexts = 0; });
  for (let i = 0; i <= 10; i++) {
    if (i) await cdp.click('#lobby-travel');
    await cdp.wait(async () => cdp.evaluate(south => {
      const canvas = document.querySelector('canvas.town-canvas');
      return document.querySelector('#lobby-ui')?.classList.contains('south-gate') === south &&
        canvas && getComputedStyle(canvas).visibility === 'visible' &&
        !document.querySelector('.town-loading') && !canvas.getContext('webgl2').isContextLost();
    }, i % 2 === 1), timeout);
    await cdp.wait(async () => cdp.evaluate(count => window.releasedContexts === count, i), timeout);
    assert.equal(await cdp.evaluate(() => {
      const canvases = document.querySelectorAll('canvas.town-canvas');
      canvases[0].addEventListener('webglcontextlost', () => window.releasedContexts++, { once: true });
      return canvases.length;
    }), 1);
  }
  await cdp.goto(url + '/characters');
  assert.equal(await preview(), first);
  console.log('廣場與南門往返五次，十張舊畫布均釋放 context。返回選角後預覽一致。');
} finally {
  await cdp.close();
}
