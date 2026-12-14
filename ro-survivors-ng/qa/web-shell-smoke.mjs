import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

// 本機預覽會移除 worker。用虛擬網址觸發正式安裝流程，所有請求只讀取本機建置目錄。
const root = path.resolve(process.argv[2] ?? 'dist/ro-survivors-ng/browser');
const scope = 'https://example.test/game/';
const listeners = new Map();
const cached = new Set();
const types = { '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };

/** 限制安裝請求在同一個發布目錄，缺檔時直接回報實際路徑。 */
function readShellFile(url) {
  assert.ok(url.startsWith(scope), url);
  const file = url.slice(scope.length);
  const type = types[path.extname(file)] ?? 'application/octet-stream';
  return new Response(fs.readFileSync(path.join(root, file)), { headers: { 'Content-Type': type } });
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
    open: async () => ({ put: url => cached.add(url.slice(scope.length)) }),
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
// 版本檢查必須讀取伺服器的最新結果。
assert.ok(!cached.has('build-info.json'));
console.log('預載', cached.size, '個檔案，涵蓋', bundles.length, '個程式與樣式檔。');
