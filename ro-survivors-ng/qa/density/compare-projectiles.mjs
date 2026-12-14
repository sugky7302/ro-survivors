import assert from 'node:assert/strict';
import { createBattleTestPlayer } from '../battle-test-player.mjs';
import { launchChrome } from '../cdp.mjs';

/** 在場景開始步進前固定相機，排除角色動畫、地圖與時間差異，只比較投射物和普通預警。 */
function installComparison() {
  window.profileSession = arena => {
    arena.driver.start = () => {
      window.comparePixels = async () => {
        const scene = arena.scene;
        const { rendererRef: renderer, cameraRef: camera, sceneRef: world } = scene.world;
        const gl = renderer.getContext();
        for (const child of world.children) child.visible = child === scene.fxLayer;
        for (const child of scene.fxLayer.children) child.visible = false;
        camera.position.set(1200, 850, 1600);
        camera.lookAt(1200, 0, 1200);
        const shots = Array.from({ length: 500 }, (_, id) => ({
          id, owner: 'monster', skillId: 'test', x: 960 + id % 25 * 20, y: 1010 + Math.floor(id / 25) * 20,
        }));
        const pixels = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
        /** 讀回顏色緩衝區。這裡會同步等待繪製完成，不得混入效能取樣。 */
        const capture = async () => {
          scene.world.render();
          gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          const digest = await crypto.subtle.digest('SHA-256', pixels);
          const rgba = new Uint32Array(pixels.buffer);
          const foreground = [];
          for (let i = 0; i < rgba.length; i++) {
            if (rgba[i] !== rgba[0]) foreground.push(i, rgba[i]);
          }
          return {
            hash: new Uint8Array(digest).toHex(), draws: renderer.info.render.calls,
            width: gl.drawingBufferWidth, height: gl.drawingBufferHeight,
            background: rgba[0], foreground, coverage: foreground.length / 2,
          };
        };
        const empty = await capture();
        scene.renderProjectiles({ projectiles: shots });
        const opaque = await capture();
        for (let id = 0; id < 3; id++) {
          scene.bossVisuals.renderTelegraph(id, {
            x: 1150 + id * 50, y: 1200, radius: 125, remainingMs: 100 + id * 20, totalMs: 300,
          });
        }
        const warnings = await capture();
        scene.applyDisplaySettings({ screenShake: false, fxOpacity: 0.4 });
        scene.renderProjectiles({ projectiles: shots });
        const translucent = await capture();
        scene.applyDisplaySettings({ screenShake: false, fxOpacity: 1 });
        scene.renderProjectiles({ projectiles: shots });
        const restored = await capture();
        scene.renderProjectiles({ projectiles: [] });
        const cleared = await capture();
        const batch = world.getObjectByName('battle-projectile-batch');
        const released = [];
        if (batch) {
          for (const [key, object] of Object.entries({ batch, geometry: batch.geometry, material: batch.material })) {
            object.addEventListener('dispose', () => released.push(key));
          }
        }
        arena.dispose();
        return { empty, opaque, warnings, translucent, restored, cleared, released };
      };
    };
  };
}

/** 還原非背景像素，保留顏色資訊以區分光球輪廓與材質變色。 */
function unpack(frame) {
  const image = new Uint32Array(frame.width * frame.height).fill(frame.background);
  for (let i = 0; i < frame.foreground.length; i += 2) image[frame.foreground[i]] = frame.foreground[i + 1];
  delete frame.foreground;
  return image;
}

/** 合批會改變矩陣相乘的順序。檢查每個不同的像素是否仍緊鄰兩張圖的同色輪廓。 */
function compare(before, after) {
  assert.equal(before.width, after.width);
  assert.equal(before.height, after.height);
  const a = unpack(before);
  const b = unpack(after);
  const width = before.width;
  const offsets = [-width, width, -1, 1];
  let changed = 0;
  let interior = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] === b[i]) continue;
    changed++;
    if (!offsets.some(d => a[i + d] === b[i]) || !offsets.some(d => b[i + d] === a[i])) interior++;
  }
  return { changed, interior };
}

const cdp = await launchChrome({ width: 1280, height: 800 });
try {
  const results = [];
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: '(' + installComparison + ')()' });
  for (const port of process.argv.slice(2)) {
    const url = 'http://127.0.0.1:' + Number(port);
    const id = await createBattleTestPlayer(cdp, url);
    await cdp.goto(url + '/battle?stageId=mvp_arena&characterId=' + encodeURIComponent(id));
    await cdp.wait(() => cdp.evaluate(() => !!window.comparePixels), { timeoutMs: 30000 });
    const row = await cdp.evaluate(() => window.comparePixels());
    assert.equal(row.restored.hash, row.warnings.hash);
    assert.equal(new Set([row.empty, row.opaque, row.warnings, row.translucent, row.cleared].map(x => x.hash)).size, 5);
    results.push(row);
  }
  const [before, after] = results;
  assert.equal(results.length, 2);
  const differences = {};
  for (const key of ['empty', 'opaque', 'warnings', 'translucent', 'restored', 'cleared']) {
    differences[key] = compare(before[key], after[key]);
  }
  console.log(JSON.stringify({ before, after, differences }, null, 2));
  for (const key of ['empty', 'translucent', 'cleared']) assert.equal(after[key].hash, before[key].hash, key);
  for (const key of ['opaque', 'warnings', 'restored']) {
    assert.equal(differences[key].interior, 0, key);
    assert.ok(differences[key].changed <= before[key].coverage / 1000, key);
  }
  assert.equal(before.opaque.draws, 500);
  assert.equal(after.opaque.draws, 1);
  assert.deepEqual(after.released, ['batch', 'geometry', 'material']);
} finally {
  await cdp.close();
}
