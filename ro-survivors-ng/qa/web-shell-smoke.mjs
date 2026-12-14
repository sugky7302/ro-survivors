import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

// 本機預覽會移除 worker。用虛擬網址觸發正式安裝流程，所有請求只讀取本機建置目錄。
const root = path.resolve(process.argv[2] ?? 'dist/ro-survivors-ng/browser');
const scope = 'https://example.test/game/';
const listeners = new Map();
const cached = new Map();
let offline = false;
const types = { '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };

/** 限制安裝請求在同一個發布目錄，缺檔時直接回報實際路徑。 */
function readShellFile(url) {
  assert.equal(offline, false, '離線時不得要求網路');
  assert.ok(url.startsWith(scope), url);
  const file = url.slice(scope.length);
  const type = types[path.extname(file)] ?? 'application/octet-stream';
  // 開發建置依照 serve.py 掛載遊戲素材。發布目錄必須自備所有檔案。
  const source = file.startsWith('assets/') && root === path.resolve('dist/ro-survivors-ng/browser')
    ? path.join('game-assets', file.slice('assets/'.length)) : path.join(root, file);
  return new Response(fs.readFileSync(source), { headers: { 'Content-Type': type } });
}

vm.runInNewContext(fs.readFileSync(path.join(root, 'sw.js'), 'utf8'), {
  URL,
  fetch: readShellFile,
  self: {
    registration: { scope },
    location: new URL('sw.js?v=qa', scope),
    clients: { matchAll: async () => [] },
    addEventListener: (name, handler) => listeners.set(name, handler),
  },
  caches: {
    open: async () => ({
      put: (url, response) => cached.set(url.slice(scope.length), response),
      match: request => cached.get(request.url.slice(scope.length)),
    }),
    delete: () => cached.clear(),
  },
});

let installation;
listeners.get('install')({ waitUntil: promise => { installation = promise; } });
await installation;
const bundles = fs.readdirSync(root).filter(name => /^(main|chunk|styles)-[\w-]+\.(js|css)$/.test(name));
assert.equal(bundles.filter(name => name.startsWith('main-')).length, 1);
assert.ok(bundles.some(name => name.startsWith('styles-')));
assert.ok(bundles.some(name => name.startsWith('chunk-')));
for (const file of ['index.html', 'app-manifest.json', 'locales/index.json', ...bundles]) {
  assert.ok(cached.has(file), file);
}
offline = true;
for (const file of ['world/midgard.jpg', 'assets/stages/louyang.jpg']) {
  let result;
  listeners.get('fetch')({
    request: new Request(new URL(file, scope)),
    respondWith: promise => { result = promise; },
  });
  const bytes = new Uint8Array(await (await result).arrayBuffer());
  assert.deepEqual([...bytes.slice(0, 3)], [255, 216, 255], file);
}
assert.ok(![...cached.keys()].some(file => file.startsWith('assets/maps/') || file.startsWith('expansion/maps/')));
// 版本檢查必須讀取伺服器的最新結果。
assert.ok(!cached.has('build-info.json'));
console.log('預載', cached.size, '個檔案，涵蓋', bundles.length, '個程式與樣式檔。');
