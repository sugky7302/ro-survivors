import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkDataLocalization, readCjkValues } from './check-data-localization.mjs';

test('檢查字串值和樣板內容，略過註解和屬性名稱', () => {
  const source = [
    '// 註解',
    "const a = { '欄名': 'Plain', label: '護甲', kana: 'かな', weapon: '검' };",
    'const title = `Rank ${rank} 級`;',
  ].join('\n');
  assert.deepEqual(readCjkValues(source, 'data.ts'), [
    { line: 2, text: '護甲' }, { line: 2, text: 'かな' }, { line: 2, text: '검' }, { line: 3, text: ' 級' },
  ]);
});

test('遊戲資料的中日韓字串符合例外清單', () => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const result = checkDataLocalization(root);
  assert.ok(result.inspected > 0);
  assert.deepEqual(result.diagnostics, []);
});
