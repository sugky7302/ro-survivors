import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStaticModuleLoader } from './load-static-module.mjs';

/** 列出數值與其欄位路徑。翻譯 key 及來源欄位的搬移不會改變數值指紋。 */
function collectNumbers(value, parts = [], result = []) {
  if (typeof value === 'number') result.push([parts, Object.is(value, -0) ? '-0' : String(value)]);
  else if (value && typeof value === 'object') {
    const keys = Array.isArray(value) ? Object.keys(value) : Object.keys(value).sort();
    for (const key of keys) collectNumbers(value[key], [...parts, key], result);
  }
  return result;
}

/** 將物件欄位依名稱排序，同時保留陣列的原順序。 */
function canonicalValue(value) {
  if (Array.isArray(value)) return value.map(canonicalValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonicalValue(value[key])]));
  }
  return value;
}

/** 對正式資料模組的實際匯出值或 JSON 欄位建立可重現的 SHA-256 快照。 */
export function fingerprintData(root, tables) {
  const load = createStaticModuleLoader(root);
  return tables.map((table) => {
    const { field, mode, source } = table;
    const value = field.split('.').reduce((entry, key) => entry?.[key], load(source));
    if (!value || typeof value !== 'object') throw new Error(`${source} 缺少資料欄位 ${field}。`);
    if (mode !== 'values' && mode !== 'numbers') throw new Error(`${table.id} 的快照模式無效。`);
    const captured = mode === 'numbers' ? collectNumbers(value) : canonicalValue(value);
    return {
      ...table,
      count: Object.keys(captured).length,
      sha256: createHash('sha256').update(JSON.stringify(captured)).digest('hex'),
    };
  });
}

/** 以遷移前的識別碼核對清單，避免移除或重複資料表時仍通過快照檢查。 */
export function checkBaselineIds(tables) {
  const expected = JSON.parse(fs.readFileSync(new URL('./required-baseline-ids.json', import.meta.url), 'utf8'));
  const ids = new Set();
  for (const { id } of tables) {
    if (typeof id !== 'string' || !id || ids.has(id)) throw new Error(`無效或重複的資料指紋：${id}。`);
    ids.add(id);
  }
  const missing = expected.filter(id => !ids.has(id));
  if (missing.length) throw new Error(`缺少資料指紋：${missing.join('、')}。`);
}

const script = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === script) {
  const root = path.resolve(path.dirname(script), '..');
  const baselineFile = path.join(root, 'docs/data-baseline.json');
  const baseline = JSON.parse(fs.readFileSync(baselineFile, 'utf8'));
  checkBaselineIds(baseline);
  const actual = fingerprintData(root, baseline);
  if (process.argv[2] === '--write') {
    fs.writeFileSync(baselineFile, JSON.stringify(actual, null, 2) + '\n');
    console.log(`已擷取 ${actual.length} 組靜態資料快照。`);
  } else {
    const differences = actual.filter((row, index) =>
      row.sha256 !== baseline[index].sha256 || row.count !== baseline[index].count);
    for (const row of differences) console.error(`${row.id}：資料快照已改變（${row.source} #${row.field}）。`);
    if (differences.length) process.exitCode = 1;
    else console.log(`靜態資料快照相符：${actual.length} 組。`);
  }
}
