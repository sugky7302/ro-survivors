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
  assert.ok(result.inspected >= 59);
  assert.deepEqual(result.diagnostics, []);
});

test('僅略過 JSON 根層的編輯器與來源資訊，巢狀文字及陣列仍須檢查', () => {
  const source = JSON.stringify({
    $source: '資料來源', $schema: '結構', rows: [{ $source: '顯示用', name: '검', list: ['遊戲'] }],
  });
  assert.deepEqual(readCjkValues(source, 'sample.data.json'), [
    { line: 1, text: '顯示用', field: '$source' },
    { line: 1, text: '검', field: 'name' },
    { line: 1, text: '遊戲', field: 'list' },
  ]);
});

test('空資料清單必須失敗', () => {
  assert.match(checkDataLocalization('.', []).diagnostics[0].message, /未掃描/);
});
