import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkOfflineApi, inspectOfflineSource } from './check-offline-api.mjs';

test('C3 整個 src 無線上 API 請求', () => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const result = checkOfflineApi(root);
  assert.ok(result.inspected > 0);
  assert.deepEqual(result.diagnostics, []);
});

test('C3 阻擋線上 API、非素材 fetch、未知的動態目的地與 fetch 別名', () => {
  const from = 'src/example.ts';
  for (const code of [
    "import { HttpClient as Client } from '@angular/common/http';",
    "import('@angular/common/http');",
    "new WebSocket('wss://example.invalid');",
    "new window['EventSource']('/api/events');",
    "navigator.sendBeacon('/api/telemetry', 'value');",
    "fetch('https://example.invalid/assets/icon.png');",
    "window.fetch('/api/characters');",
    "globalThis['fetch']('/assets/../api/characters');",
    "fetch('assets/%2e%2e/api/characters');",
    'fetch(url);',
    'const load = window.fetch;',
  ]) {
    assert.ok(inspectOfflineSource(code, from).length > 0, code);
  }
  assert.deepEqual(inspectOfflineSource(`
    fetch('assets/maps/prontera/map.json');
    window['fetch']('/assets/sounds/ef_coin.wav');
  `, from), []);
});

test('C3 已核對的動態素材請求限於原檔案、呼叫形態與次數', () => {
  const from = 'src/widgets/battle-arena/ui/battle-arena-session.ts';
  const asset = 'const mapUrl = resolveManifestMapUrl(manifest, mapId); fetch(mapUrl, { signal: this.lifetime.signal });';
  assert.deepEqual(inspectOfflineSource(asset, from), []);
  assert.equal(inspectOfflineSource(asset + 'fetch(mapUrl, { signal: this.lifetime.signal });', from).length, 1);
  assert.equal(inspectOfflineSource('fetch(otherUrl);', from).length, 1);
  assert.equal(inspectOfflineSource(asset, 'src/other.ts').length, 1);
  assert.equal(inspectOfflineSource("const mapUrl = 'https://example.invalid/api'; fetch(mapUrl, { signal: this.lifetime.signal });", from).length, 1);
});
