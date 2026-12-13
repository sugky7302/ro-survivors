import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { globSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { stripVTControlCharacters } from 'node:util';

const root = path.resolve(import.meta.dirname, '..');

/** 把兩套測試工具的清單轉成相同的專案相對路徑，保留重複項目供比對。 */
function discover(cli, args) {
  const output = execFileSync(process.execPath, [path.join(root, 'node_modules', cli), ...args], {
    cwd: root, encoding: 'utf8',
  });
  return stripVTControlCharacters(output).split(/\r?\n/)
    .map(line => line.trim().replaceAll('\\', '/'))
    .filter(line => line.startsWith('src/'))
    .sort();
}

test('核心只由 Node 執行，其餘測試只由 Angular 執行，兩份清單涵蓋所有測試檔', () => {
  const files = globSync('src/**/*.{spec,test}.ts', { cwd: root })
    .map(file => file.replaceAll('\\', '/')).sort();
  /** 以目錄所有權判斷執行環境，獨立於兩套工具的收錄設定。 */
  const isCore = file => /^src\/(engine|game)\//.test(file);
  const core = discover('vitest/vitest.mjs', ['list', '--filesOnly', '--config', 'vitest.core.config.mjs']);
  const angular = discover('@angular/cli/bin/ng.js', ['test', '--list-tests']);
  assert.ok(core.length > 0, '核心測試清單不得為空。');
  assert.deepEqual(core, files.filter(isCore));
  assert.deepEqual(angular, files.filter(file => !isCore(file)));
});
