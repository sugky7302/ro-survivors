import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { release } from './release.mjs';

/** 使用隔離的素材來源和舊網站。所有內容都是測試資料，不複製本機授權檔案。 */
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ro-release-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  /** 寫入最小測試網站所需的巢狀檔案。 */
  function write(file, value = 'test') {
    const dest = path.join(root, file);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, typeof value === 'string' ? value : JSON.stringify(value));
  }
  write('release/index.html', 'old');
  write('release/retired.js');
  write('original/manifest.json', { sprites: { poring: 'sprites/poring.json' }, maps: {} });
  write('original/sprites/poring.json', { image: 'poring.png' });
  write('original/sprites/poring.png');
  for (const name of ['geffen.jpg', 'geffen-mask.svg', 'og.jpg']) write('splash/' + name);
  const catalog = {};
  for (const kind of ['outfit', 'hair', 'headwear', 'robe']) {
    const parts = { m: { json: 'personal-cosmetics/' + kind + '/demo.json' } };
    catalog[kind] = [{ parts: kind === 'robe' ? { knight: parts } : parts }];
    write('library/' + kind + '/demo.json', { sheet: 'demo.png' });
    write('library/' + kind + '/demo.png');
  }
  write('library/catalog.json', catalog);
  fs.symlinkSync('original', path.join(root, 'game-assets'), 'dir');
  fs.symlinkSync('splash', path.join(root, 'game-splash'), 'dir');
  fs.symlinkSync('../library', path.join(root, 'original/personal-cosmetics'), 'dir');
  /** 模擬建置完成，讓測試聚焦在發布前後的檔案與失敗處理。 */
  function build() {
    for (const file of ['index.html', 'sw.js', 'locales/index.json', 'build-info.json']) {
      write('dist/ro-survivors-ng/browser/' + file, 'new');
    }
  }
  return { root, build, write };
}

test('替換舊網站並將三個素材入口實體化', t => {
  const { root, build } = fixture(t);
  release(root, build, stage => {
    assert.equal(fs.readFileSync(path.join(root, 'release/index.html'), 'utf8'), 'old');
    assert.equal(fs.readFileSync(path.join(stage, 'index.html'), 'utf8'), 'new');
  });
  const output = path.join(root, 'release');
  assert.equal(fs.existsSync(path.join(output, 'retired.js')), false);
  assert.equal(fs.existsSync(path.join(root, '.release-tmp')), false);
  for (const entry of fs.readdirSync(output, { recursive: true, withFileTypes: true })) {
    assert.equal(entry.isSymbolicLink(), false);
  }
  fs.unlinkSync(path.join(root, 'library/robe/demo.png'));
  for (const name of ['assets/personal-cosmetics/robe/demo.png', 'splash/geffen.jpg', 'assets/manifest.json']) {
    assert.ok(fs.existsSync(path.join(output, name)));
  }
});

for (const file of ['game-assets', 'game-splash', 'splash/geffen.jpg', 'original/manifest.json',
  'original/sprites/poring.json', 'original/sprites/poring.png', 'original/personal-cosmetics', 'library/catalog.json', 'library/robe/demo.png']) {
  test('建置前攔截缺檔並保留舊網站：' + file, t => {
    const { root } = fixture(t);
    fs.unlinkSync(path.join(root, file));
    assert.throws(() => release(root, assert.fail, assert.fail), /缺少素材目錄|缺少發布檔案/);
    assert.equal(fs.readFileSync(path.join(root, 'release/index.html'), 'utf8'), 'old');
  });
}

test('拒絕其他外部連結與不完整的調色圖集', t => {
  const { root, write } = fixture(t);
  fs.symlinkSync('../../splash', path.join(root, 'library/hair/extra'), 'dir');
  assert.throws(() => release(root, assert.fail, assert.fail), /不允許/);
  fs.unlinkSync(path.join(root, 'library/hair/extra'));
  write('library/hair/demo.json', { sheet: 'demo.png', indexedSheet: 'missing.png' });
  assert.throws(() => release(root, assert.fail, assert.fail), /missing.png/);
});

test('建置或預載驗證失敗時，上一版和其他發布工作的暫存目錄保持原狀', t => {
  const { root, build, write } = fixture(t);
  /** 模擬發布流程在切換前拋出錯誤。 */
  const fail = () => { throw new Error('測試中斷'); };
  assert.throws(() => release(root, fail, assert.fail), /測試中斷/);
  assert.throws(() => release(root, build, fail), /測試中斷/);
  assert.equal(fs.existsSync(path.join(root, '.release-tmp')), false);
  write('.release-tmp/previous/index.html', 'backup');
  assert.throws(() => release(root, build, assert.fail), /EEXIST/);
  assert.equal(fs.readFileSync(path.join(root, '.release-tmp/previous/index.html'), 'utf8'), 'backup');
  assert.equal(fs.readFileSync(path.join(root, 'release/index.html'), 'utf8'), 'old');
});

test('已移開上一版但新目錄無法就位時恢復舊網站', t => {
  const { root, build } = fixture(t);
  assert.throws(() => release(root, build, stage => {
    // 模擬驗證結束後暫存內容消失，迫使第二次重新命名失敗。
    fs.renameSync(stage, path.join(root, 'missing-stage'));
  }), { code: 'ENOENT' });
  assert.equal(fs.readFileSync(path.join(root, 'release/index.html'), 'utf8'), 'old');
  assert.ok(fs.existsSync(path.join(root, 'release/retired.js')));
  assert.equal(fs.existsSync(path.join(root, '.release-tmp')), false);
});
