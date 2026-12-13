import assert from 'node:assert/strict';
import test from 'node:test';
import { checkBaselineIds } from './check-data-baseline.mjs';
import baseline from '../docs/data-baseline.json' with { type: 'json' };

test('搬移來源不應影響識別碼，遺漏或重複均須失敗', () => {
  checkBaselineIds(baseline.map(table => ({ ...table, source: 'src/game/fixture.ts' })));
  assert.throws(() => checkBaselineIds(baseline.slice(1)), /缺少資料指紋/);
  assert.throws(() => checkBaselineIds([...baseline, baseline[0]]), /重複的資料指紋/);
});
