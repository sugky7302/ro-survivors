import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { festival, firstDropSeconds, measure, profiles, progression } from './measure-hunts.mjs';

test('首次取得計入失敗整局與局內出現時刻，無來源不可報零分鐘', () => {
  assert.equal(firstDropSeconds([[[30, 0.5]]], 100), 130);
  assert.equal(firstDropSeconds([[[90, 1], [10, 0.5]]], 100), 50);
  assert.equal(firstDropSeconds([[], [[10, 1]]], 100), 110);
  assert.throws(() => firstDropSeconds([[]], 100));
});

test('所有出征關卡只列四種難度，且只有高階地獄提供誓約', () => {
  const stages = Map.groupBy([...profiles()], ([entry]) => entry.stageId);
  assert.equal(stages.size, 20);
  for (const [stage, cases] of stages) {
    const expected = [['normal', 0], ['hard', 0], ['nightmare', 0], ['hell6', 0]];
    if (cases[0][0].gate.tier >= 3) {
      for (let count = 1; count <= 4; count++) expected.push(['hell6', count]);
    }
    assert.deepEqual(cases.map(([, level, count]) => [level, count]), expected, stage);
  }
});

test('舊報表保留有效組合，抽查首領、共圖入口和地獄封頂', () => {
  const file = new URL('../../docs/battle-fsd-split/T65.4-HUNTS.tsv', import.meta.url);
  const [header, ...archive] = readFileSync(file, 'utf8').trimEnd().split('\n');
  // 歷史報表包含已停用的地獄分級及低難度誓約。僅比對仍可出征的列。
  const lines = archive.filter(line => {
    const [, level, count] = line.split('\t');
    return level === 'hell6' || (['normal', 'hard', 'nightmare'].includes(level) && count === '0');
  });
  const cases = new Map([...profiles()].map(args => {
    const [entry, level, count] = args;
    return [[entry.stageId, level, count].join('\t'), args];
  }));
  assert.equal(lines.length, 104);
  for (const line of lines) {
    const fields = line.split('\t');
    const args = cases.get(fields.slice(0, 3).join('\t'));
    assert.ok(args, line);
    const [entry, level, count] = args;
    assert.ok(Number(fields.at(-1)) > 0);
    if (level === 'normal' && count === 0 || entry.stageId === 'geffen' && level === 'hell6' && count === 4) {
      const row = measure(...args);
      assert.equal(Object.keys(row).join('\t'), header);
      assert.deepEqual(fields, Object.values(row).map(v => typeof v === 'number' ? String(+v.toFixed(4)) : v));
      if (entry.stageId === 'prontera') assert.equal(+row.minutes.toFixed(2), 1300);
      if (level === 'hell6') assert.deepEqual([row.expMult, row.gearMult, row.cardMult, row.jewelMult], [3, 3.5, 2.5, 3]);
    }
  }
});

test('三種職業用先行區域裝備和安全精煉即可跨過每道 GS 門檻', () => {
  const rows = progression();
  assert.equal(rows.length, 17);
  for (const row of rows) {
    for (const job of ['archer', 'mage', 'swordsman']) {
      assert.ok(row[job + 'Safe'] >= row.gate, row.stageId + '/' + job);
    }
  }
});

test('洛陽同組頭目不重複發放，造型與點香使用相同碎片', () => {
  const rows = festival();
  assert.deepEqual(rows.map(r => r.guaranteed), [5, 1, 0]);
  assert.deepEqual(rows.map(r => r.expectedRuns), [2, 3, 10]);
  assert.deepEqual(rows.map(r => r.incenseCost), [20, 10, 5]);
  assert.ok(Math.abs(rows[2].natural - 0.2) < 0.015);
  assert.equal(rows[2].incense, 1);
});
